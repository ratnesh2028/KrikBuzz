# Phase 3 — Simulator, ball storage, matches/balls routes, WebSocket replay

**Status:** passed locally (2026-12-25). Live deploy pending Phase 2 inputs.

## What was built

- **Simulator** (`server/src/sim/simulator.js`): a loop that bowls one ball every 2.5 s from a deterministic script (`generateMatch(cycle % 3)`). When a script ends, the cycle increments and the next script starts. It keeps `state` in memory (`cycle`, `index`, `lastSeq`, current `open` over, locked overs, last scored over) and checkpoints `matches` in MongoDB after every inserted ball.
- **Over helpers** (`server/src/sim/openOver.js`): `findOpenOver` (the single predictable over = the next unstarted over), `isOverStart`, `overIsComplete`, `targetFromScript`.
- **Routes**: `GET /api/matches` (team names, current score per innings, cycle, target, open over, squads), `GET /api/matches/:id/balls?since=` (all balls with `seq > since`, ascending), and `POST /api/matches/:id/simulate` (admin-only; 401 anonymous, 403 fan; runs one tick early).
- **WebSocket hub** (`server/src/realtime/hub.js`): `ws` server on `/ws?matchId=demo&since=<seq>`, rooms per match, per-socket replay buffer, 30 s ping/pong heartbeat.
- **Index page entry**: `server/src/index.js` connects everything — DB, seed, AI services, simulator init, HTTP server, hub, first ball immediately, then scheduled ticks — and handles SIGTERM/SIGINT cleanly.

## How one ball reaches a fan

1. `setTimeout` fires → `tick()` → `mutex.runExclusive(tickOnce)`.
2. `tickOnce` inserts the ball document (with `seq = lastSeq + 1` and a template or cached commentary line) into `balls`.
3. After the insert succeeds it advances `state`, updates the `matches` checkpoint, recalculates `state.open`.
4. It calls `broadcast('demo', ball)`. Each socket in the room gets the JSON; sockets still replaying get it pushed into their private buffer.
5. It broadcasts a `state` snapshot (`cycle`, `innings`, `open`, `target`, `lastScored`).

The browser does not poll: it loads a REST baseline once and then listens on the socket.

## How reconnect replays without gaps or duplicates

- Client stores the highest `seq` it has (`lastSeqRef`) and opens the socket with `since=<that seq>`.
- Server adds the socket to the room **first** with a buffer, so anything bowled during the replay query is captured.
- Server reads `balls` where `seq > since` in order, sends them, then flushes the buffered frames, skipping balls already sent (seq ≤ last sent), then stops buffering.
- There is no `await` between flushing the buffer and clearing it.
- Client ignores any ball whose `seq <= lastSeqRef`.

## Why this way

Storing the ball first and advancing memory second means a crash can never broadcast a ball that is not in the database. The room-first, buffer-then-replay order means there is no window where a live ball can slip between the database read and the next live send — the two classic causes of a missed or doubled ball.

## Gate evidence (run, not assumed)

- `node scripts/smoke.mjs http://127.0.0.1:3000`: `PASS simulate: fan gets 403`, `PASS simulate: anonymous gets 401`, `PASS balls exist, in order`, `PASS 50 clients each get 2+ balls`, `PASS no gaps or duplicates`, `PASS spread between clients under 1s (2 ms)`, `PASS replay starts at since+1, no gap` → **ALL PASSED**.
- Browser flow (Playwright at 360×800): went offline, missed balls 58–60, came back online → 3 missed balls caught up, newest first, no duplicates, no gaps in the retained window.
