import { createHash } from 'node:crypto';

// The facts an AI commentator is allowed to use. No score, no run rate.
export function ballFacts(d) {
  return {
    innings: d.innings,
    over: d.over,
    ball: d.ball,
    batter: d.batter,
    bowler: d.bowler,
    runs: d.runs,
    extras: d.extras,
    extraType: d.extraType ?? null,
    wicket: d.wicket ? { playerOut: d.wicket.playerOut, kind: d.wicket.kind } : null,
  };
}

export function commentaryKey(d) {
  return createHash('sha1').update(JSON.stringify(ballFacts(d))).digest('hex');
}

export function templateCommentary(d) {
  const head = `${d.bowler} to ${d.batter}, `;
  if (d.wicket) {
    const how = d.wicket.kind === 'caught' ? 'caught' : 'bowled';
    return `${head}OUT! ${d.wicket.playerOut} is ${how}.`;
  }
  if (d.extraType === 'wide') return `${head}wide, one extra.`;
  if (d.extraType === 'noball') return `${head}no ball, one extra.`;
  const bat = {
    0: 'no run.',
    1: 'single.',
    2: 'two runs.',
    3: 'three runs.',
    4: 'FOUR.',
    6: 'SIX.',
  }[d.runs] ?? `${d.runs} runs.`;
  return head + bat;
}

// A generated line is accepted only if it is one short line, names a player
// from the ball, and every digit sequence appears in that ball's own facts.
export function validAiLine(line, facts) {
  if (typeof line !== 'string') return false;
  const clean = line.trim();
  if (!clean || clean.length > 160 || /[\r\n]/.test(clean)) return false;
  if (!clean.toLowerCase().includes(facts.batter.toLowerCase())
    && !clean.toLowerCase().includes(facts.bowler.toLowerCase())) return false;
  const allowed = new Set([facts.innings, facts.over, facts.ball, facts.runs, facts.extras]
    .map((n) => String(n)));
  const numbers = clean.match(/\d+(?:\.\d+)?/g) ?? [];
  return numbers.every((n) => allowed.has(n));
}
