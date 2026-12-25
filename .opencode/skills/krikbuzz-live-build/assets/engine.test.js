import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreboard, points, createLimiter, generateMatch, isLegal } from '../src/lib/engine.js';

test('wides add runs but no ball', () => {
  const s = scoreboard([
    { runs: 4, extras: 0, extraType: null }, { runs: 0, extras: 1, extraType: 'wide' }]);
  assert.deepEqual([s.runs, s.overs, s.runRate], [5, '0.1', 30]);
});
test('points', () => {
  assert.equal(points('0-5', 5), 10);
  assert.equal(points('6-10', 11), 3);
  assert.equal(points('0-5', 11), 0);
});
test('5 per 10s', () => {
  let t = 0;
  const ok = createLimiter(5, 10000, () => t);
  for (let i = 0; i < 5; i++) assert.ok(ok('u'));
  assert.ok(!ok('u'));
  t = 10001;
  assert.ok(ok('u'));
});
test('match is repeatable and overs have at most 6 legal balls', () => {
  assert.deepEqual(generateMatch(1), generateMatch(1));
  const count = {};
  for (const d of generateMatch(2)) if (isLegal(d)) count[`${d.innings}-${d.over}`] = (count[`${d.innings}-${d.over}`] ?? 0) + 1;
  assert.ok(Object.values(count).every((n) => n <= 6));
});
