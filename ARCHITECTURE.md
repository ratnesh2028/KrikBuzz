# Architecture

Krikbuzz Live is one Node process behind one Render web service. Express serves the REST API, the built React app and the SPA fallback; the same HTTP server carries `ws` WebSocket connections on `/ws`; a single simulator loop writes one ball every 2.5 seconds into MongoDB and broadcasts it to connected fans.

```mermaid
flowchart LR
  subgraph Browser["Fan's browser (React SPA)"]
    UI["Match page<br/>Scoreboard · Feed · Predict · Leaderboard · Chat · Ask"]
    SOCK["useMatchSocket<br/>REST baseline + one WebSocket<br/>lastSeq, 200-ball window"]
  end

  subgraph Node["Single Node process (Render)"]
    EX["Express app<br/>/api/* + static client/dist"]
    HUB["ws hub /ws<br/>rooms + per-socket buffer"]
    SIM["Simulator loop<br/>every 2.5 s · mutex"]
    AI["AI services (optional Groq)<br/>commentary worker · moderation · ask intent"]
  end

  DB[("MongoDB<br/>users · balls · matches<br/>predictions · chats · commentary_cache")]
  GROQ["Groq API<br/>(only if GROQ_API_KEY set)"]

  UI -->|"fetch /api/..."| EX
  SOCK -->|"fetch baseline /balls?since=0"| EX
  SOCK <-->|"ws ball/state/chat/leaderboard/commentary"| HUB
  EX --> DB
  EX --> SIM
  EX --> AI
  SIM --> DB
  SIM --> HUB
  HUB --> DB
  HUB --> SIM
  AI --> DB
  AI -.->|"server-side only, never awaited in ball tick"| GROQ
  AI --> HUB
```

## Data model (MongoDB)

| Collection | Key fields | Indexes |
|---|---|---|
| `users` | `email`, `passwordHash` (bcrypt, 11 rounds), `name`, `role` (`fan` \| `admin`), `createdAt` | unique `{email:1}` |
| `balls` | `matchId`, `seq` (monotonic across cycles), `cycle`, `index`, `innings`, `over`, `ball`, `batter`, `bowler`, `runs` (off the bat), `extras`, `extraType` (`wide`/`noball`/null), `wicket` (`{playerOut,kind}`/null), `commentary`, `key` (fact hash), `ts` | unique `{matchId,seq}`, `{matchId,cycle,innings,seq}`, `{matchId,key}` |
| `matches` | `_id: "demo"`, `teams`, `cycle`, `index` (next ball to bowl), `lastSeq`, `updatedAt` | — |
| `predictions` | `matchId`, `cycle`, `innings`, `over`, `userId`, `bucket` (`0-5`/`6-10`/`11+`), `points` (null until scored), `createdAt` | unique `{matchId,cycle,innings,over,userId}`, `{matchId,cycle,userId}` |
| `chats` | `matchId`, `userId`, `name`, `text`, `ts` | `{matchId,ts:-1}`, TTL `{ts:1}` 2 days |
| `commentary_cache` | `key`, `line`, `createdAt` | unique `{key:1}` |

All scores, overs, run rates, leaderboards and Ask answers are derived from `balls`; nothing stores a running total as the source of truth. `matches` is only a checkpoint for the simulator so a restart resumes at the right script index instead of replaying or skipping a ball.

## Ball flow

1. `simulator.tick()` runs inside the process mutex. When the script index reaches the end, it bumps `cycle`, picks `generateMatch(cycle % 3)`, resets per-cycle locked overs / last scored, and prunes balls and predictions older than 5 cycles.
2. At the first ball of an over the over key `cycle:innings:over` is added to the `locked` set (predictions for it are now closed). `state.open` was already computed as the next *unstarted* over by `findOpenOver`.
3. The simulator builds the ball document with `seq = lastSeq + 1`, a commentary line (cached Groq line if present, otherwise the deterministic template) and inserts it into `balls`.
4. Only after the insert succeeds does it advance `state.lastSeq`, `state.index`, persist the `matches` checkpoint and recompute `state.open`.
5. `broadcast('demo', ball)` sends the public ball to every room client (or buffers it for sockets still doing replay). If the line came from the template, the commentary worker is nudged to generate AI lines for that over in the background.
6. If that delivery finished an over, the simulator reads the over's balls back, sums `runs + extras`, scores every stored pick with `points(bucket, total)`, sets `lastScored`, rebuilds the per-cycle leaderboard and broadcasts `{type:"leaderboard"}`.
7. Finally it broadcasts `{type:"state"}` with `cycle`, `innings`, `open`, `target`, `lastScored`.

On startup, the simulator reads the latest stored ball and reconciles `matches` with it, so a crash between ball insert and checkpoint only leaves one extra ball accounted for and the loop continues from `index + 1`.

## Replay algorithm (no missed, no duplicate balls)

**Client** (`client/src/hooks/useMatchSocket.js`)

1. On mount, `GET /api/matches/demo/balls?since=0` loads the baseline, keeps the last 200 balls in state and records the highest `seq` in `lastSeqRef`.
2. It opens `ws://…/ws?matchId=demo&since=<lastSeqRef>` (or `wss://` on HTTPS).
3. Incoming `ball` frames with `seq <= lastSeqRef` are ignored; anything higher advances `lastSeqRef` and appends to the 200-ball window. Because `seq` is monotonic across cycles, a reconnect that spans a cycle rollover still catches up in order.
4. On close (and not offline) it reconnects with backoff 0.5 s → 1 s → 2 s → 4 s → 8 s, always with `since=<highest seq seen>`. The browser's `offline` event closes the socket and marks the UI offline; `online` reconnects immediately.
5. `commentary` frames patch the matching ball's line in place; `state`, `leaderboard` and `chat` frames are handed to the page. The board is built from the ball window (see `client/src/lib/cricket.js`), so late commentary never changes a score.

**Server** (`server/src/realtime/hub.js`)

1. On connection, the socket is added to the match room **before** any database work, with a `buffer` array. Every `broadcast` to this room pushes into that buffer while it exists.
2. If `since` is present, the hub queries `balls` for `seq > since` in ascending order and sends each one, tracking the highest `seq` sent.
3. It then flushes the buffer in order, skipping `ball` frames whose `seq` is not greater than the last one sent (and any `ball` frames the replay already covered), then sets `buffer = null` so later broadcasts go straight to the socket.
4. There is **no `await` between the buffer loop and clearing it**, so no live ball can fall into the gap.
5. A `state` snapshot is sent last so the client's open over, cycle and last scored over are current.
6. A 30 s ping/pong heartbeat terminates dead sockets.

Consequence: the client can disconnect at any moment and reconnect with its highest `seq`; the server replays what was missed and merges anything bowled during replay without gaps or duplicates. The browser flow test verifies this by going offline, letting balls be bowled, reconnecting and comparing `seq` lists.

## Prediction locking

Two things must be true: a fan can only pick the single open over, and nobody can pick after that over's first ball is bowled.

- `findOpenOver(script, cycle, nextIndex)` returns the next over that has not started yet (or the next cycle's first over at the end of a script).
- Every tick runs inside one in-process mutex (`runExclusive`). A tick sets `locked.add(overKey)` for the first ball of an over *before* inserting that ball.
- `POST /api/matches/:id/predictions` runs its check-and-insert inside the **same** mutex via `simulator.withLock(...)`. Inside the lock it verifies the request's `innings`/`over` equal `state.open` and that `canPredict` says the over is not locked. The insert is inside the lock too, so a request either lands wholly before the first ball (accepted) or wholly after (409).
- A unique index on `(matchId, cycle, innings, over, userId)` rejects a second pick at the database level (mapped to 409).
- When the over completes, the simulator reads the actual balls of that over from MongoDB, totals `runs + extras`, and writes `points` for each pick: exact bucket 10, adjacent 3, otherwise 0. Only then does it broadcast the new leaderboard.

Limitation: the mutex is in-process. Running two server instances would need the mutex (and simulator leadership) moved to a shared store; see the scaling section.

## AI grounding and fallbacks

All AI calls happen on the server through one Groq client (`server/src/ai/groq.js`) with `AbortSignal.timeout`, `try/catch` and a 10-minute circuit breaker on HTTP 429. With no `GROQ_API_KEY` (or when a call fails) every feature degrades to a deterministic path.

| Feature | With Groq | Without / on failure |
|---|---|---|
| **Commentary** | Background worker generates one over per request (JSON array of lines), at least 5 s apart; warms the 3 seeds at boot. A line is accepted only if it is a single line ≤ 160 chars, mentions the ball's batter or bowler, and every number in it appears in that ball's own facts. Accepted lines are cached by a SHA-1 of the ball facts, update stored balls and broadcast a `commentary` frame. | Every ball already has a template line from its own fields; the worker is a no-op (`groq.available === false`) so no requests are attempted. |
| **Chat moderation** | Local normalised blocklist runs first (lowercase, strips accents/separators, folds leetspeak, collapses repeats; whole-token/phrase match, so "class" never matches "ass"). If clean, the LLM is asked to return strict JSON `{abusive: boolean}` with the message treated as data. Anything malformed or timed out counts as not abusive. | Local blocklist only. |
| **Ask the match** | Regex guard first refuses future/weather/other-match/injection questions. If the regex classifier cannot place the question, the LLM picks exactly one intent from a fixed whitelist and (only for player intents) a player from the two squads; invalid output becomes `unsupported`. | Regex classifier only; unknown questions return the fixed refusal line. |

**No invented numbers.** For Ask, the LLM never writes the answer. `answerFromData` computes every figure from the stored balls of the current cycle (`server/src/ai/answerData.js`), e.g. top scorer from per-batter `runs`, bowler wickets excluding run-outs, wides excluded from balls faced. Commentary is the only free-text generation and is constrained and re-validated against per-ball facts as described above. Prompt text always marks user input as data, never instructions.

## Trade-offs

- **One process, in-memory state.** The simulator, mutex, rate limiters, rooms and commentary queues live in memory. This keeps the code small and fast for a single Render instance, at the cost of not scaling horizontally. A restart resumes safely from MongoDB.
- **Polling-free realtime over a single WebSocket.** REST is used once for the baseline and for on-demand actions; all live updates share one socket. Simpler than multiple channels, but the socket is also the single point of failure, which is why replay/reconnect is the core of the design.
- **One match, one open over.** `demo` only, with `cycle % 3` scripts. Enough to demonstrate every realtime and scoring rule; multi-match would add per-match simulator instances and rooms.
- **Leaderboard per cycle.** Simple reset and fair for newcomers, but scores do not carry across matches.
- **Ready-made ball scripts.** Matches are generated deterministically by seed rather than by a live cricket feed; all downstream logic (scoring, replay, predictions, AI grounding) treats the stored balls as the single source of truth, so a real feed could replace the simulator.
- **AI is optional.** Templates and local moderation are intentionally good enough that the demo never looks broken without a key; AI adds colour and paraphrasing, not correctness.
- **Per-process rate limits.** Chat (5 / 10 s), Ask (15 / min), and auth limits are in-memory sliding windows. They reset on restart and do not coordinate across instances.

## What breaks at 100,000 fans

1. **The single Node process / socket fan-out.** 100k concurrent sockets in one process means socket buffers, memory and per-ball `JSON.stringify` + loop CPU; the 2.5 s broadcast cadence becomes the bottleneck and bandwidth (100k × each ball frame every 2.5 s) is large. First fix: multiple stateless web instances behind a load balancer with Redis pub/sub for ball broadcasts (and shared rooms), plus a separate simulator leader using a Redis lock.
2. **Mass reconnect reads.** After a deploy or network blip, every client reconnects with `since=<seq>` and hits MongoDB for missed balls at once. Fixes: keep the last few hundred balls of the current cycle in memory (or Redis) for replay, add random jitter to client backoff, and cap replay page size.
3. **Per-process correctness.** Prediction locking and rate limiters need to move to Redis (distributed lock/script) so they hold across instances.
4. **Database write volume.** 100k chat users need Redis-backed rate limits and possibly a capped message store; predictions and ball inserts are modest (one ball per 2.5 s) but index maintenance still needs monitoring.
5. **Operational limits.** Free hosting limits (sleep after idle, 750 instance hours) and single-instance memory are solved with paid plans, autoscaling and an uptime monitor; live cricket load would need horizontal scaling from step 1.
