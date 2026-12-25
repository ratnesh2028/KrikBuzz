import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectId } from 'mongodb';
import { createFakeDb } from './helpers/fakeDb.js';
import { createSimulator } from '../src/sim/simulator.js';
import { generateMatch, points } from '../src/lib/engine.js';

test('simulator stores every ball with seq, locks an over, and scores predictions', async () => {
  const db = createFakeDb();
  const simulator = createSimulator({ db, getLeaderboard: async () => [] });
  await simulator.init();
  const script = generateMatch(0);

  assert.deepEqual(simulator.getOpen(), { cycle: 0, innings: 1, over: 1 });
  assert.equal(simulator.canPredict(0, 1, 1), true);
  assert.equal(simulator.canPredict(0, 1, 2), false);

  const userId = new ObjectId();
  await simulator.withLock(async () => {
    assert.equal(simulator.canPredict(0, 1, 1), true);
    await db.collection('predictions').insertOne({
      matchId: 'demo', cycle: 0, innings: 1, over: 1, userId, bucket: '6-10', points: null,
    });
    await assert.rejects(
      () => db.collection('predictions').insertOne({
        matchId: 'demo', cycle: 0, innings: 1, over: 1, userId, bucket: '0-5', points: null,
      }),
      (error) => error.code === 11000,
    );
  });

  const first = await simulator.tick();
  assert.equal(first.ball.seq, 1);
  assert.equal(simulator.canPredict(0, 1, 1), false, 'over 1 locks as soon as its first ball is bowled');
  assert.equal(simulator.canPredict(0, 1, 2), true);
  assert.deepEqual(simulator.getOpen(), { cycle: 0, innings: 1, over: 2 });

  for (let i = 0; i < 20; i += 1) {
    const pred = await db.collection('predictions').findOne({ innings: 1, over: 1 });
    if (pred.points !== null) break;
    await simulator.tick();
  }
  const over1 = script.filter((d) => d.innings === 1 && d.over === 1);
  const total = over1.reduce((sum, d) => sum + d.runs + d.extras, 0);
  const pred = await db.collection('predictions').findOne({ innings: 1, over: 1 });
  assert.equal(pred.points, points('6-10', total));

  const stored = await db.collection('balls').find({ matchId: 'demo' }).sort({ seq: 1 }).toArray();
  assert.deepEqual(stored.map((b) => b.seq), stored.map((_, i) => i + 1));
  assert.equal(stored.length, over1.length);
  assert.deepEqual(simulator.getOpen(), { cycle: 0, innings: 1, over: 2 });

  await simulator.tick(); // first ball of over 2
  assert.equal(simulator.canPredict(0, 1, 2), false);
  assert.deepEqual(simulator.getOpen(), { cycle: 0, innings: 1, over: 3 });

  const state = simulator.getState();
  assert.equal(state.cycle, 0);
  assert.deepEqual(state.lastScored, { cycle: 0, innings: 1, over: 1, total });
  assert.equal(state.target, script.filter((d) => d.innings === 1)
    .reduce((sum, d) => sum + d.runs + d.extras, 0) + 1);
});
