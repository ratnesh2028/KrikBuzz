import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { BUCKETS } from '../lib/engine.js';
import { requireAuth } from '../lib/auth.js';
import { MATCH_ID } from '../sim/simulator.js';

export function createPredictionsRouter({ db, simulator }) {
  const router = Router();
  const predictions = db.collection('predictions');
  const notFound = (res) => res.status(404).json({ error: 'Match not found.' });

  router.post('/matches/:id/predictions', requireAuth, async (req, res) => {
    if (req.params.id !== MATCH_ID) return notFound(res);
    const { innings, over, bucket } = req.body ?? {};
    if (!Number.isInteger(innings) || innings < 1 || !Number.isInteger(over) || over < 1
      || !BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: 'Send innings, over and bucket (0-5, 6-10 or 11+).' });
    }

    const outcome = await simulator.withLock(async () => {
      const open = simulator.getOpen();
      if (open.innings !== innings || open.over !== over
        || !simulator.canPredict(open.cycle, innings, over)) {
        return { conflict: 'That over is locked. Pick the open over instead.' };
      }
      const doc = {
        matchId: MATCH_ID,
        cycle: open.cycle,
        innings,
        over,
        userId: new ObjectId(req.user.id),
        bucket,
        points: null,
        createdAt: new Date(),
      };
      try {
        const result = await predictions.insertOne(doc);
        doc._id = result.insertedId;
        return { doc };
      } catch (error) {
        if (error?.code === 11000) {
          return { conflict: 'You have already predicted this over.' };
        }
        throw error;
      }
    });
    if (outcome.conflict) return res.status(409).json({ error: outcome.conflict });

    const p = outcome.doc;
    return res.status(201).json({
      prediction: {
        id: p._id.toString(),
        matchId: p.matchId,
        cycle: p.cycle,
        innings: p.innings,
        over: p.over,
        userId: req.user.id,
        bucket: p.bucket,
        points: p.points,
      },
    });
  });

  router.get('/matches/:id/predictions/me', requireAuth, async (req, res) => {
    if (req.params.id !== MATCH_ID) return notFound(res);
    const state = simulator.getState();
    const cycles = [...new Set([state.cycle, state.open.cycle])];
    const rows = await predictions.find({
      matchId: MATCH_ID,
      userId: new ObjectId(req.user.id),
      cycle: { $in: cycles },
    }).sort({ cycle: 1, innings: 1, over: 1 }).toArray();
    return res.json({
      predictions: rows.map((p) => ({
        id: p._id.toString(),
        cycle: p.cycle,
        innings: p.innings,
        over: p.over,
        bucket: p.bucket,
        points: p.points,
      })),
      cycle: state.cycle,
      open: state.open,
    });
  });

  return router;
}
