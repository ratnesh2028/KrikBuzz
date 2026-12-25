import { Router } from 'express';
import { scoreboard, TEAMS } from '../lib/engine.js';
import { buildLeaderboard } from '../lib/leaderboard.js';
import { getBallsSince } from '../lib/balls.js';
import { MATCH_ID } from '../sim/simulator.js';

export function createMatchesRouter({ db, simulator }) {
  const router = Router();
  const notFound = (res) => res.status(404).json({ error: 'Match not found.' });

  router.get('/matches', async (req, res) => {
    const state = simulator.getState();
    const balls = await db.collection('balls')
      .find({ matchId: MATCH_ID, cycle: state.cycle })
      .sort({ seq: 1 })
      .toArray();
    const first = scoreboard(balls.filter((b) => b.innings === 1));
    const second = scoreboard(balls.filter((b) => b.innings === 2));
    res.json({
      matches: [{
        id: MATCH_ID,
        teams: TEAMS.map((team) => team.name),
        squads: Object.fromEntries(TEAMS.map((team) => [team.name, team.players])),
        status: 'live',
        cycle: state.cycle,
        innings: state.innings,
        target: state.target,
        open: state.open,
        score: {
          current: state.innings === 1 ? first : second,
          innings1: first,
          innings2: second,
        },
      }],
    });
  });

  router.get('/matches/:id/balls', async (req, res) => {
    if (req.params.id !== MATCH_ID) return notFound(res);
    const raw = req.query.since;
    let since = 0;
    if (raw !== undefined) {
      if (!/^\d+$/.test(String(raw))) {
        return res.status(400).json({ error: 'since must be a non-negative integer.' });
      }
      since = Number(raw);
      if (!Number.isSafeInteger(since)) {
        return res.status(400).json({ error: 'since is too large.' });
      }
    }
    const balls = await getBallsSince(db, MATCH_ID, since);
    return res.json({ balls });
  });

  router.get('/matches/:id/leaderboard', async (req, res) => {
    if (req.params.id !== MATCH_ID) return notFound(res);
    const { cycle } = simulator.getState();
    const leaderboard = await buildLeaderboard(db, MATCH_ID, cycle);
    return res.json({ leaderboard, cycle });
  });

  return router;
}
