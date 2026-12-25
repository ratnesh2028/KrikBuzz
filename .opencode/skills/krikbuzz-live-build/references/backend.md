# Backend

## Collections and indexes
- users: email (unique, lowercased), passwordHash (bcrypt), name, role ("fan" default; signup NEVER accepts role). Seed one admin at boot from ADMIN_EMAIL/ADMIN_PASSWORD.
- balls: matchId, seq, cycle, innings, over, ball, batter, bowler, runs, extras, extraType, wicket, commentary, ts. Unique index {matchId,seq}.
- predictions: matchId, cycle, innings, over, userId, bucket, points (null until scored). Unique index {matchId,cycle,innings,over,userId}.
- chats: matchId, userId, name, text, ts (TTL index, 2 days).
- commentary_cache: key (unique), line.
- matches: id "demo", teams, cycle, index (position in script), lastSeq.

## Simulator (sim/)
- A cycle = one two-innings match from `generateMatch(cycle % 3)` in engine.js. Same seed gives the same match, so AI commentary can be cached.
- One ball every 2500 ms (rule: at least one per 3s), no pauses between overs or innings, loops forever.
- For each ball, in this order: (1) if it starts a new over, mark that over locked in memory, (2) seq = lastSeq+1, (3) insert into DB, (4) only if insert succeeded update lastSeq and match state, (5) broadcast, (6) if the over is complete, score predictions and broadcast leaderboard.
- Use a self-scheduling `setTimeout` loop with try/catch, NOT `setInterval` with async (ticks would overlap).
- On boot read cycle, index, lastSeq from DB, so a Render restart continues. seq NEVER resets.
- At cycle start delete balls older than the last 5 cycles (free DB is 512 MB).
- Scoreboard = `scoreboard(balls of current cycle and innings)`. Never keep a second hand-updated total.
- simulate route: admin triggers one tick through the same function. Guard with a "busy" flag so two ticks never run together.

## WebSocket replay without gaps or duplicates (the main grading item)
```js
// realtime/hub.js
import { WebSocketServer } from 'ws';
const rooms = new Map();                       // matchId -> Set<client>

export function attachHub(server, getBallsSince) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    const q = new URL(req.url, 'http://x').searchParams;
    const client = { ws, buffer: [] };         // buffer !== null means "still replaying"
    const matchId = q.get('matchId') || 'demo';
    if (!rooms.has(matchId)) rooms.set(matchId, new Set());
    rooms.get(matchId).add(client);            // join BEFORE the DB query, so nothing is lost
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('close', () => rooms.get(matchId).delete(client));
    ws.on('error', () => ws.close());
    try {
      let last = Number(q.get('since')) || 0;
      if (q.has('since')) {
        for (const b of await getBallsSince(matchId, last)) { send(ws, b); last = b.seq; }
      }
      for (const m of client.buffer) if (m.type !== 'ball' || m.seq > last) send(ws, m);
      client.buffer = null;                    // no await between the loop and this line
    } catch { ws.close(1011); }
  });
  setInterval(() => wss.clients.forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false; ws.ping();
  }), 30000);
}
const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
export function broadcast(matchId, msg) {
  for (const c of rooms.get(matchId) ?? []) c.buffer ? c.buffer.push(msg) : send(c.ws, msg);
}
```
getBallsSince returns plain objects that include `type:"ball"`. Other message types: `commentary` {seq,line}, `chat`, `leaderboard`, `state` (scoreboard + open over).

## Predictions
- Exactly one over is open: the one after the over now being bowled (use the script, so after the last over of an innings it is over 1 of the next innings). Send it as `open:{cycle,innings,over}` in `state` messages and in GET /api/matches.
- Request must match the open innings and over, else 409. Check this on the server immediately before insert. Client clocks are never trusted.
- Duplicate: catch Mongo error code 11000, return 409.
- When the over completes (or the innings ends early): total = bat runs + all extras of that over; `points(pick, total)` from engine.js; update all predictions of that over.
- Leaderboard: sum points by userId for the match, sorted desc, top 20.

## Chat
Order: auth -> length 1..300 -> rate limit (`createLimiter(5,10000)`, else 429) -> moderation (else 422) -> save -> broadcast -> return.
Render text as plain text in React. Never use dangerouslySetInnerHTML.

## Security and tests
helmet (CSP must allow same-origin ws and the fonts used), express.json({limit:'10kb'}), JWT_SECRET from env (refuse to boot without it), rate limit login and ask. Validate every input type (reject objects where a string is expected, which blocks Mongo operator injection).
Tests with `node --test`: engine, rate limit, role check, prediction lock.

## Redis (G1, only after everything is deployed, when the user asks)
Keep all fan-out behind `broadcast()`. Then: publish to a Redis channel, each instance subscribes and sends to its own sockets. Only ONE instance runs the simulator (Redis `SET lock NX PX`, renewed). Open-over lock and rate limits must move to Redis/DB. Demonstrate 2 instances locally with docker-compose; two always-on free Render services would exceed the free hours.
