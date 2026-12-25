import { Router } from 'express';
import { requireAuth } from '../lib/auth.js';
import { createLimiter } from '../lib/engine.js';
import { MATCH_ID } from '../sim/simulator.js';

export function createAskRouter({ askService }) {
  const router = Router();
  const allow = createLimiter(15, 60000); // 15 questions a minute per fan

  router.post('/matches/:id/ask', requireAuth, async (req, res) => {
    if (req.params.id !== MATCH_ID) return res.status(404).json({ error: 'Match not found.' });
    const { question } = req.body ?? {};
    if (typeof question !== 'string') {
      return res.status(400).json({ error: 'Question text is required.' });
    }
    const clean = question.trim();
    if (clean.length < 1 || clean.length > 300) {
      return res.status(400).json({ error: 'Question must be between 1 and 300 characters.' });
    }
    if (!allow(req.user.id)) {
      return res.status(429).json({ error: 'You are asking too quickly. Give it a moment and try again.' });
    }
    const answer = await askService.ask(clean);
    return res.json({ answer });
  });

  return router;
}
