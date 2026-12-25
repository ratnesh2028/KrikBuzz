import { generateMatch } from '../lib/engine.js';
import { broadcast } from '../realtime/hub.js';
import { ballFacts, commentaryKey, validAiLine } from './facts.js';
import { extractJson } from './groq.js';

export const COMMENTARY_GAP_MS = 5000;
export const MATCH_ID = 'demo';

export function createCommentaryService({ db, groq, gapMs = COMMENTARY_GAP_MS }) {
  const cache = new Map();
  const queue = []; // over refs "seed:innings:over", live requests first
  const queued = new Set();
  let current = null;
  let working = false;
  let stopped = true;
  let lastRequestAt = 0;
  let timer = null;

  async function init() {
    const rows = await db.collection('commentary_cache').find({}).toArray();
    for (const row of rows) if (row.key && row.line) cache.set(row.key, row.line);
  }

  function ballsOfOver(seed, innings, over) {
    return generateMatch(seed).filter((d) => d.innings === innings && d.over === over);
  }

  function missingFor(seed, innings, over) {
    return ballsOfOver(seed, innings, over)
      .map((d) => ({ facts: ballFacts(d), key: commentaryKey(d) }))
      .filter((item) => !cache.has(item.key));
  }

  function requestOver(seed, innings, over, { front = true } = {}) {
    if (!groq.available) return;
    const ref = `${seed}:${innings}:${over}`;
    if (current === ref || queued.has(ref)) {
      if (front && current !== ref) {
        const i = queue.indexOf(ref);
        if (i > 0) { queue.splice(i, 1); queue.unshift(ref); }
      }
      return;
    }
    if (!missingFor(seed, innings, over).length) return;
    queued.add(ref);
    if (front) queue.unshift(ref);
    else queue.push(ref);
    pump();
  }

  function warmAll() {
    if (!groq.available) return;
    for (const seed of [0, 1, 2]) {
      const seen = new Set();
      for (const d of generateMatch(seed)) {
        const ref = `${d.innings}:${d.over}`;
        if (seen.has(ref)) continue;
        seen.add(ref);
        requestOver(seed, d.innings, d.over, { front: false });
      }
    }
  }

  function pump() {
    if (stopped || working || !queue.length || !groq.available) return;
    const now = Date.now();
    const cooldownLeft = groq.cooldownUntil() - now;
    const wait = Math.max(groq.inCooldown() ? cooldownLeft : 0, lastRequestAt + gapMs - now);
    if (wait > 0) {
      if (!timer) {
        timer = setTimeout(() => { timer = null; pump(); }, wait);
        timer.unref?.();
      }
      return;
    }
    const ref = queue.shift();
    current = ref;
    working = true;
    generateOver(ref)
      .catch((error) => console.warn('[commentary] worker error:', error?.message ?? error))
      .finally(() => {
        lastRequestAt = Date.now();
        queued.delete(ref);
        current = null;
        working = false;
        pump();
      });
  }

  async function acceptLine(key, facts, raw) {
    const line = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!validAiLine(line, facts)) return false;
    cache.set(key, line);
    await db.collection('commentary_cache').updateOne(
      { key },
      { $set: { key, line, createdAt: new Date() } },
      { upsert: true },
    );
    const balls = db.collection('balls');
    const affected = await balls.find({ matchId: MATCH_ID, key }, { projection: { seq: 1, _id: 0 } }).toArray();
    if (affected.length) {
      await balls.updateMany({ matchId: MATCH_ID, key }, { $set: { commentary: line } });
      for (const { seq } of affected) broadcast(MATCH_ID, { type: 'commentary', seq, line });
    }
    return true;
  }

  async function generateOver(ref) {
    const [seed, innings, over] = ref.split(':').map(Number);
    const missing = missingFor(seed, innings, over);
    if (!missing.length) return;
    const content = await groq.chat({
      system: 'You are a crisp cricket radio commentator. Write one short commentary line per ball using ONLY the given JSON facts. Do not add scores, statistics, targets, run rates, or any numbers that are not in that ball\'s JSON. Do not invent fielders. Return a JSON array of strings in the same order, one line per ball, under 140 characters each. No markdown.',
      user: JSON.stringify(missing.map((item) => item.facts)),
      maxTokens: 1400,
      temperature: 0.35,
      timeoutMs: 9000,
    });
    if (!content) return;
    const lines = extractJson(content);
    if (!Array.isArray(lines) || lines.length !== missing.length) return;
    const accepted = [];
    for (let i = 0; i < missing.length; i += 1) {
      if (await acceptLine(missing[i].key, missing[i].facts, lines[i])) accepted.push(missing[i].key);
    }
    return accepted;
  }

  return {
    init,
    requestOver,
    warmAll,
    start() { stopped = false; pump(); },
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    cachedLine: (key) => cache.get(key) ?? null,
    inspect() {
      return { queued: queue.length, working, cooldown: groq.inCooldown(), cached: cache.size };
    },
  };
}
