import { generateMatch, points, TEAMS } from '../lib/engine.js';
import { createMutex } from '../lib/mutex.js';
import { buildLeaderboard } from '../lib/leaderboard.js';
import { publicBall } from '../lib/serialize.js';
import { broadcast } from '../realtime/hub.js';
import { commentaryKey, templateCommentary } from '../ai/facts.js';
import {
  findOpenOver, isOverStart, overIsComplete, overKey, targetFromScript,
} from './openOver.js';

export const MATCH_ID = 'demo';
export const BALL_INTERVAL_MS = 2500;
const TEAM_NAMES = TEAMS.map((team) => team.name);

export function createSimulator({
  db, getCommentary = () => null, getLeaderboard = buildLeaderboard,
}) {
  const balls = db.collection('balls');
  const matches = db.collection('matches');
  const predictions = db.collection('predictions');
  const mutex = createMutex();
  let state = null;
  let busy = false;
  let stopped = true;
  let timer = null;

  async function init() {
    let doc = await matches.findOne({ _id: MATCH_ID });
    const latest = await balls.find({ matchId: MATCH_ID }).sort({ seq: -1 }).limit(1).next();
    if (!doc) {
      doc = {
        _id: MATCH_ID,
        teams: TEAM_NAMES,
        cycle: latest?.cycle ?? 0,
        index: latest ? latest.index + 1 : 0,
        lastSeq: latest?.seq ?? 0,
      };
      await matches.insertOne(doc);
    } else if (latest && latest.seq > (doc.lastSeq ?? 0)) {
      // A crash after ball insert but before checkpoint: trust the stored ball.
      doc.cycle = latest.cycle;
      doc.index = latest.index + 1;
      doc.lastSeq = latest.seq;
      await matches.updateOne({ _id: MATCH_ID }, {
        $set: { cycle: doc.cycle, index: doc.index, lastSeq: doc.lastSeq, updatedAt: new Date() },
      });
    }
    const cycle = doc.cycle ?? 0;
    const script = generateMatch(cycle % 3);
    state = {
      cycle,
      index: Math.min(doc.index ?? 0, script.length),
      lastSeq: doc.lastSeq ?? 0,
      script,
      locked: new Set(),
      lastScored: null,
      open: findOpenOver(script, cycle, Math.min(doc.index ?? 0, script.length)),
    };
  }

  function snapshot() {
    const last = state.index > 0
      ? state.script[Math.min(state.index - 1, state.script.length - 1)]
      : null;
    return {
      matchId: MATCH_ID,
      cycle: state.cycle,
      innings: last?.innings ?? 1,
      open: { ...state.open },
      target: targetFromScript(state.script),
      lastScored: state.lastScored,
    };
  }

  async function tickOnce() {
    let { cycle, index, script } = state;
    if (index >= script.length) {
      cycle += 1;
      index = 0;
      script = generateMatch(cycle % 3);
      state.cycle = cycle;
      state.index = 0;
      state.script = script;
      state.lastScored = null;
      state.locked = new Set();
      await Promise.all([
        balls.deleteMany({ matchId: MATCH_ID, cycle: { $lt: cycle - 4 } }),
        predictions.deleteMany({ matchId: MATCH_ID, cycle: { $lt: cycle - 4 } }),
      ]);
    }
    const d = script[index];
    if (isOverStart(script, index)) state.locked.add(overKey(cycle, d.innings, d.over));
    for (const k of state.locked) {
      if (Number(k.split(':')[0]) < cycle) state.locked.delete(k);
    }

    const seq = state.lastSeq + 1;
    const key = commentaryKey(d);
    const commentary = getCommentary();
    const cached = commentary?.cachedLine(key) ?? null;
    const doc = {
      matchId: MATCH_ID,
      seq,
      cycle,
      index,
      ...d,
      wicket: d.wicket ? { ...d.wicket } : null,
      commentary: cached ?? templateCommentary(d),
      key,
      ts: new Date(),
    };
    await balls.insertOne(doc);

    // Only after the delivery is safely stored do we advance state.
    state.lastSeq = seq;
    state.index = index + 1;
    await matches.updateOne({ _id: MATCH_ID }, {
      $set: {
        teams: TEAM_NAMES, cycle, index: state.index, lastSeq: seq, updatedAt: new Date(),
      },
    });
    state.open = findOpenOver(script, cycle, state.index);
    const ball = publicBall(doc);
    broadcast(MATCH_ID, ball);
    if (!cached) commentary?.requestOver(cycle % 3, d.innings, d.over);

    if (overIsComplete(script, index)) {
      const overBalls = await balls.find({
        matchId: MATCH_ID, cycle, innings: d.innings, over: d.over,
      }).toArray();
      const total = overBalls.reduce((sum, b) => sum + b.runs + b.extras, 0);
      const picks = await predictions.find({
        matchId: MATCH_ID, cycle, innings: d.innings, over: d.over,
      }).toArray();
      if (picks.length) {
        await predictions.bulkWrite(picks.map((p) => ({
          updateOne: { filter: { _id: p._id }, update: { $set: { points: points(p.bucket, total) } } },
        })));
      }
      state.lastScored = { cycle, innings: d.innings, over: d.over, total };
      const leaderboard = await getLeaderboard(db, MATCH_ID, cycle);
      broadcast(MATCH_ID, { type: 'leaderboard', matchId: MATCH_ID, cycle, leaderboard });
    }
    broadcast(MATCH_ID, { ...snapshot(), type: 'state' });
    return { ball, scored: state.lastScored };
  }

  function tick() {
    if (busy) return Promise.resolve(null);
    busy = true;
    return mutex.runExclusive(tickOnce).finally(() => { busy = false; });
  }

  function scheduleNext(delay) {
    if (stopped) return;
    timer = setTimeout(async () => {
      if (busy) { scheduleNext(250); return; }
      try {
        await tick();
      } catch (error) {
        console.error('[sim] tick failed:', error);
      }
      if (!stopped) scheduleNext(BALL_INTERVAL_MS);
    }, delay);
  }

  return {
    init,
    tick,
    start() {
      if (!state) throw new Error('Call init() before start()');
      stopped = false;
      scheduleNext(BALL_INTERVAL_MS);
    },
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    withLock: (task) => mutex.runExclusive(task),
    canPredict(cycle, innings, over) {
      if (!state?.open) return false;
      const { cycle: c, innings: i, over: o } = state.open;
      return c === cycle && i === innings && o === over
        && !state.locked.has(overKey(cycle, innings, over));
    },
    getOpen: () => ({ ...state.open }),
    getState: snapshot,
  };
}
