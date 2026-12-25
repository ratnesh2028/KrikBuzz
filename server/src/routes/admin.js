import { Router } from 'express';
import { requireAuth } from '../lib/auth.js';
import { requireAdmin } from '../lib/roles.js';
import { MATCH_ID } from '../sim/simulator.js';

export function createAdminRouter({ simulator }) {
  const router = Router();

  // Auth first: 401 anonymous, 403 fan, 200 admin.
  router.post('/matches/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    if (req.params.id !== MATCH_ID) return res.status(404).json({ error: 'Match not found.' });
    const result = await simulator.tick();
    if (!result) {
      return res.status(409).json({ error: 'A delivery is already being processed. Try again.' });
    }
    return res.json({ ok: true, ball: result.ball, scored: result.scored });
  });

  return router;
}
