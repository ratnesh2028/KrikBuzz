# Interview walkthrough — Krikbuzz Live

Short, plain-language answers you can give when asked how the project works. Read the matching `phase-N.md` for more detail on any point. If a question is about something not listed here (deploy, Groq with a real key, Redis, PWA), say honestly whether it is built yet.

## 1. The 30-second pitch

"Krikbuzz Live is a mobile-first live cricket match centre. A simulator bowls a ball every 2.5 seconds into MongoDB, broadcasts it over a WebSocket with replay so no ball is lost on reconnect, and the React app shows the score, this over's ball chips, ball-by-ball commentary, per-over predictions, a per-match leaderboard, moderated chat and an Ask feature. Every number — score, top scorer, run rate, leaderboard, prediction points — is computed from stored ball data. The LLM, when a key is set, only paraphrases commentary, classifies a question and helps with moderation; it never invents a stat."

## 2. Reconnect: how no ball is missed or doubled

**Q: A fan loses network for a few seconds. What happens?**
A: The client keeps `lastSeqRef` = highest ball `seq` it has. When the socket closes it reconnects with backoff (0.5, 1, 2, 4, 8 s) to `/ws?matchId=demo&since=<lastSeqRef>`. The server adds the socket to the match room **first**, with a per-socket buffer. Then it queries MongoDB for balls with `seq > since`, sends them in order, flushes the buffer skipping any ball whose `seq` was already sent, and only then disables buffering (with no `await` in between). A `state` snapshot follows. Incoming balls with `seq <= lastSeqRef` are ignored on the client.

**Q: Why join the room before the database read?**
A: If you read the database first and added the socket afterwards, a ball bowled during the read would be missed. Joining first means that ball lands in the buffer; the replay sends the history and the buffer sends the live tail, with the `seq` check removing duplicates.

**Q: What about the browser going offline?**
A: The `offline` event closes the socket and shows a status strip; `online` reconnects immediately with the same `since`, so the missed balls replay. This was tested: offline, three balls bowled, online → all three appeared, newest first, no gaps or duplicates.

**Q: How big is the client's ball list?**
A: The latest 200 balls in memory (`MAX_BALLS`), so the board is rebuilt from a bounded window and a fresh page load re-syncs from `GET /api/matches/demo/balls?since=0`.

## 3. Predictions: locking and scoring

**Q: When can a fan predict, and how do you stop a pick landing after the over has started?**
A: Only the single open over — the next over that has not started — can be predicted. The simulator's tick and the prediction route share one in-process mutex. A tick marks the over `locked` and inserts the first ball inside the lock; the route checks "is this the open over and not locked?" and inserts the pick inside the same lock. So a pick either fully happens before the first ball or gets a 409. A unique index on `(matchId, cycle, innings, over, userId)` also blocks a second pick for the same over.

**Q: How are points scored?**
A: When the final ball of an over is stored, the simulator reads that over's balls from MongoDB, sums `runs + extras`, and scores every pick: exact bucket = 10 points, adjacent bucket = 3, otherwise 0. Buckets are `0-5`, `6-10`, `11+`.

**Q: Why is the leaderboard per cycle?**
A: Each simulated match (cycle) starts a fresh table so old picks cannot dominate. `buildLeaderboard` aggregates scored predictions for the current cycle, grouped by fan, sums points, sorts by points (ties by user id), top 20, and joins the fan's name. It is recomputed and broadcast after every scored over.

**Q: What does `cycle` mean?**
A: A zero-based match counter. Scripts repeat three seeds (`seed = cycle % 3`); `seq` on balls is monotonic across cycles, which is why reconnect still works across a match rollover.

## 4. No invented stats (AI grounding)

**Q: How do you make sure the AI doesn't make up numbers?**
A: Three separate mechanisms:
1. **Ask**: the LLM only classifies the question into one of 11 fixed intents (and optionally picks a player from the two squads). All answer text and numbers come from `answerFromData`, which computes them from the stored balls of the current cycle. Anything else (future predictions, weather, other matches, required run rate, prompt injection) is refused with a fixed sentence. Without a key, regex classification does the same job.
2. **Commentary**: each ball gets a template line from its own fields immediately. AI lines are generated in the background (never inside the ball loop), and a line is accepted only if it is one line ≤ 160 chars, mentions the ball's batter or bowler, and every number in it appears in that ball's own facts. Otherwise the template stays.
3. **Moderation**: the local blocklist is deterministic; the LLM, if used, returns only `{abusive: true/false}` as data and failures fall back to "not abusive".

**Q: Where is the Groq key?**
A: Only on the server, in `.env` or Render env vars. The browser never calls Groq; all AI calls go through `server/src/ai/groq.js` with a timeout and a 10-minute cooldown after a 429.

**Be honest:** real Groq calls have not been exercised yet because no API key was provided; the code paths and fallbacks are unit-tested and the full smoke passes with the key removed.

## 5. What breaks at 100,000 fans

**Q: What is the first thing to break?**
A: The single Node process — 100k sockets in one process means memory and socket buffers, plus CPU for serialising and fanning out every ball every 2.5 s, plus the network bandwidth of sending each ball to 100k sockets.

**Q: Then what?**
A: Database reads during a mass reconnect — every client comes back with its `since` and asks MongoDB for missed balls at once — and the in-process mutex and rate limiters, which do not hold across multiple instances.

**Q: How would you fix it?**
A: Run several web instances behind a load balancer and use Redis pub/sub so one broadcast reaches sockets on all instances; move the simulator leadership and prediction lock to Redis; keep recent balls in memory/Redis so replay avoids MongoDB; cap replay size and add random jitter to reconnect backoff; move to paid hosting/autoscaling. At that scale chat also needs Redis-backed rate limits and a bigger store.

## 6. Backend and security quick answers

- **Passwords:** bcrypt (11 rounds); login returns the same error for wrong email or password.
- **Roles:** signup always creates `fan`; admin is seeded from env at boot; `simulate` runs `requireAuth` then `requireAdmin` (401 anonymous, 403 fan).
- **Tokens:** JWT in `Authorization: Bearer`, payload has user id, email, name, role; the client stores it in `localStorage` and clears it on any 401.
- **Errors:** always `{ "error": "message" }`; unexpected errors return 500 JSON without leaking stack traces.
- **Rate limits:** chat 5 requests / 10 s per fan (429, counted before moderation); Ask 15 / minute; auth signup and login limits per IP. They are in-memory, so per process.
- **Chat:** 300 char limit, local blocklist normalisation handles leetspeak/symbol splits/Hinglish and matches whole tokens; messages expire after 2 days; broadcast as `{type:"chat"}`.
- **Replay endpoints:** `GET /api/matches/demo/balls?since=n` returns `seq > n` ascending; bad `since` is a 400.
- **Simulator crash safety:** ball insert happens before memory/checkpoint advance; on boot the simulator reconciles with the latest stored ball so it does not skip or replay one.
- **Helmet/CSP:** restricts scripts to self, fonts to Google Fonts, connections to self + ws/wss; JSON body limit 10 kb.
- **SPA fallback:** non-API GETs without a file extension return `client/dist/index.html`; unknown `/api/*` get JSON 404.

## 7. Frontend quick answers

- **Why one socket?** REST loads the baseline and handles actions; all live updates (balls, commentary patches, state, leaderboard, chat) arrive on one `/ws` connection per match page.
- **How is the score computed in the UI?** `buildBoardModel` in `client/src/lib/cricket.js` recomputes score, overs (legal balls only), run rate, chase line, this over chips, batting pair, bowler and the short summary from the ball window. Nothing is hand-typed.
- **Why do tabs stay mounted?** Panels are hidden with `hidden` so typed chat text, predictions in flight and Ask answers survive tab switches.
- **Where does "this over" come from?** The chips are the latest balls of the current over in the current innings, labelled by `ballLabel` (`•`, `1`, `4`, `wd`, `nb`, `W`) with colour plus text and `aria-label` text.
- **Accessibility:** 44px+ targets, labelled controls, proper tab roles with arrow/Home/End keys, focus moved to new Ask answers, errors as `role="alert"`, exactly one polite live region for the short score summary, reduced-motion media query, no sideways scroll at 360px, board ~30% of an 800px viewport.
- **States covered:** loading skeleton, empty (leaderboard/chat/ask/feed), error with retry for match and home, offline/reconnecting status strip, 404, login validation errors.
- **Honest limit:** browser end-to-end flows live in temporary Playwright scripts (not committed); the committed client tests cover the pure helpers in `lib/cricket.js`.

## 8. Quiz yourself

1. A fan reconnects with `since=40`. The database has balls 41–43 and ball 44 is bowled during replay. What does the fan receive, in what order? *(41, 42, 43 from the database, then 44 from the buffer; the buffer loop skips any ball with `seq` ≤ the last one already sent.)*
2. Why is the mutex needed if there is a unique index? *(The index stops one fan double-picking the same over; the mutex stops a pick landing between "is the over open?" and the first ball insert for all fans.)*
3. Where do comment numbers come from? *(The database balls of the current cycle via `answerFromData`.)*
4. What happens if the Groq call times out mid-Ask? *(`classifyQuestion` gets null and returns `unsupported`; the user sees the fixed refusal. Regex-classified questions never call Groq at all.)*
5. Why does the wicket banner reset when `cycle` changes? *(The previous match's wicket should never show on the new match's board.)*
6. What is the first bottleneck at 100k fans and the first fix? *(The single Node process with all sockets/fan-out/bandwidth; multiple instances with Redis pub/sub, then replay caching/jitter.)*
7. Name two things not done yet. *(Live deployment; real Groq key verification; Phase 7 PWA/voice, Redis multi-instance.)*
