import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth } from '../lib/auth.js';
import { createLimiter } from '../lib/engine.js';
import { broadcast } from '../realtime/hub.js';
import { publicChat } from '../lib/serialize.js';
import { MATCH_ID } from '../sim/simulator.js';

export function createChatRouter({ db, moderation }) {
  const router = Router();
  const chats = db.collection('chats');
  const allow = createLimiter(5, 10000); // 5 messages per 10 seconds per fan
  const notFound = (res) => res.status(404).json({ error: 'Match not found.' });

  router.get('/matches/:id/chat', async (req, res) => {
    if (req.params.id !== MATCH_ID) return notFound(res);
    const rows = await chats.find({ matchId: MATCH_ID }).sort({ ts: -1 }).limit(50).toArray();
    return res.json({
      chats: rows.reverse().map((row) => {
        const { type, ...chat } = publicChat(row);
        return chat;
      }),
    });
  });

  // Order: auth -> match -> length -> rate limit -> moderation -> save -> broadcast.
  router.post('/matches/:id/chat', requireAuth, async (req, res) => {
    if (req.params.id !== MATCH_ID) return notFound(res);
    const { text } = req.body ?? {};
    if (typeof text !== 'string') {
      return res.status(400).json({ error: 'Message text is required.' });
    }
    const clean = text.trim();
    if (clean.length < 1 || clean.length > 300) {
      return res.status(400).json({ error: 'Message must be between 1 and 300 characters.' });
    }
    if (!allow(req.user.id)) {
      return res.status(429).json({ error: 'You are sending messages too fast. Wait a few seconds and try again.' });
    }
    const verdict = await moderation.moderate(clean);
    if (verdict.abusive) {
      return res.status(422).json({ error: 'That message is not allowed here. Keep it respectful.' });
    }
    const doc = {
      matchId: MATCH_ID,
      userId: new ObjectId(req.user.id),
      name: req.user.name,
      text: clean,
      ts: new Date(),
    };
    const result = await chats.insertOne(doc);
    doc._id = result.insertedId;
    const pub = publicChat(doc);
    broadcast(MATCH_ID, pub);
    const { type, ...chat } = pub;
    return res.status(201).json({ chat });
  });

  return router;
}
