import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMatch } from '../src/lib/engine.js';
import {
  findOpenOver, isOverStart, overIsComplete, targetFromScript,
} from '../src/sim/openOver.js';

const script = generateMatch(0);
const firstOfInnings2 = script.findIndex((d) => d.innings === 2);
const lastOverOfMatch = (() => {
  const last = script.at(-1);
  let i = script.length - 1;
  while (i > 0 && script[i - 1].innings === last.innings && script[i - 1].over === last.over) i -= 1;
  return i;
})();

test('open over starts at over 1 and moves ahead once an over is underway', () => {
  assert.deepEqual(findOpenOver(script, 0, 0), { cycle: 0, innings: 1, over: 1 });
  // After 1.1 the first over is locked; over 2 is the only open over.
  assert.deepEqual(findOpenOver(script, 0, 1), { cycle: 0, innings: 1, over: 2 });
  // After the last ball of over 1, over 2 is still open (not started yet).
  let endOfOver1 = 0;
  while (script[endOfOver1 + 1] && script[endOfOver1 + 1].over === 1) endOfOver1 += 1;
  assert.deepEqual(findOpenOver(script, 0, endOfOver1 + 1), { cycle: 0, innings: 1, over: 2 });
  // First ball of over 2 locks it and opens over 3.
  assert.deepEqual(findOpenOver(script, 0, endOfOver1 + 2), { cycle: 0, innings: 1, over: 3 });
});

test('open over rolls to the next innings, then the next cycle', () => {
  assert.deepEqual(findOpenOver(script, 4, firstOfInnings2), { cycle: 4, innings: 2, over: 1 });
  assert.deepEqual(findOpenOver(script, 4, firstOfInnings2 + 1), { cycle: 4, innings: 2, over: 2 });
  assert.deepEqual(findOpenOver(script, 4, script.length), { cycle: 5, innings: 1, over: 1 });
  // During the final over of the match, the next cycle's first over is open.
  assert.deepEqual(findOpenOver(script, 4, lastOverOfMatch + 1), { cycle: 5, innings: 1, over: 1 });
  assert.deepEqual(findOpenOver(script, 4, lastOverOfMatch), { cycle: 4, innings: 2, over: script[lastOverOfMatch].over });
});

test('over boundary helpers', () => {
  assert.equal(isOverStart(script, 0), true);
  assert.equal(isOverStart(script, 1), false);
  const lastIndex = script.length - 1;
  assert.equal(overIsComplete(script, lastIndex), true);
  assert.equal(overIsComplete(script, 0), script[0].over !== script[1].over);
  const target = targetFromScript(script);
  const firstTotal = script.filter((d) => d.innings === 1).reduce((s, d) => s + d.runs + d.extras, 0);
  assert.equal(target, firstTotal + 1);
});
