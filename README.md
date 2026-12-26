# Krikbuzz Live

A mobile-first live cricket match centre: every ball arrives over WebSocket with commentary, the score is computed from stored ball data, fans predict each over, climb a leaderboard, chat in a moderated room and ask questions that are answered only from the match's own ball-by-ball record.

A simulated T20 ("Patna Pacers v Punjab Strikers") bowls one ball every 2.5 seconds and rolls into a fresh match after 40 overs, so there is always something live to watch.

- **Live link:** _not deployed yet — see [Deploy](#deploy-render--atlas)._
- **Local:** `http://localhost:3000` (Express serves the built React app, the API and `/ws` on one port).

## Stack

React 19 + Vite + Tailwind CSS v4 (plain JS, no TypeScript) · Node 24 + Express 5 · `ws` WebSocket · MongoDB 8 · Groq chat completions (optional, server-side only) · one Render web service in production.

## Quick start (local)

Requirements: Node 22+ and a MongoDB connection string (local `mongod` or Atlas).

```bash
cp .env.example .env          # then edit .env (never commit it)
npm --prefix server ci        # server dependencies
npm --prefix client ci --include=dev
npm run build                 # builds client/dist
npm start                     # http://localhost:3000
```

For UI development run the server (`npm run dev:server`) and Vite (`npm run dev:client`, http://localhost:5173) together; Vite proxies `/api` and `/ws` to port 3000.

Run the checks:

```bash
npm test                              # 24 unit tests (server + client helpers)
node scripts/smoke.mjs http://127.0.0.1:3000   # official smoke test, 20 checks
```

## Environment variables

Copy `.env.example` to `.env` and fill it in yourself — never paste secrets into chat or commit `.env` (it is git-ignored).

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | no (default `3000`) | HTTP + WebSocket port; Render sets it. |
| `NODE_ENV` | no (`development`) | `production` on Render. |
| `JWT_SECRET` | yes | Signs login tokens. Use a long random string (32+ chars). |
| `MONGODB_URI` | yes | MongoDB Atlas or local MongoDB connection string. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | recommended | Seeds/updates the admin account at boot. Needed for the simulator endpoint. Set both or neither. |
| `GROQ_API_KEY` | no | Enables Groq for commentary, chat moderation and question intent. Without it the app uses deterministic templates and a local blocklist. |
| `GROQ_MODEL` | no (`openai/gpt-oss-20b`) | Groq model id. Check Groq's model list before changing. |
| `DEMO_LOGIN`, `DEMO_EMAIL`, `DEMO_PASSWORD` | no | When `DEMO_LOGIN=true` and both values are set, seeds a demo fan account and shows a "Use demo login" button on `/login` via `GET /api/config`. The demo fan below is approved for public display; leave the feature off if you do not want it on a public deployment. |

## Test logins

- **Demo fan (public — approved for public display by the project owner on 25 Dec 2026):** `demo@krikbuzz.local` / `DemoFan!2026`. It is a normal `fan` account (no admin rights) that can chat, predict, ask and appear on the leaderboard. When `DEMO_LOGIN=true` with these values in the environment, `/login` also shows a one-click "Use demo login" button via `GET /api/config`.
- **Admin:** seeded at boot from `ADMIN_EMAIL` / `ADMIN_PASSWORD`; the admin credentials are not published here.
- **Local development:** the same env variables control both accounts in any environment — no real credentials are stored in this repo. If `DEMO_LOGIN` is not `true` (or the demo email/password are unset), the demo account is not seeded and the button is hidden.
- New fans can always create their own account at `/signup` (signup always creates a `fan`; roles cannot be self-assigned).

## Feature status (honest)

Verified on 2026-12-25/26 against a local MongoDB with `GROQ_API_KEY` unset (deterministic fallback mode), both locally and through a temporary public HTTPS tunnel where the full smoke suite and all 4 browser flows passed. "Live" means the permanent public Render URL, which does not exist yet.

| Area | Local | Live | Notes |
|---|---|---|---|
| `/api/health`, `/api/matches`, `/api/matches/:id/balls?since=` | done | pending deploy | Contract names and shapes exact. |
| Signup / login / roles (fan, admin) | done | pending deploy | Bcrypt hashes, JWT, signup is always `fan`. |
| Simulator + ball storage + `/api/matches/demo/simulate` | done | pending deploy | One ball / 2.5 s; `simulate` is admin-only (fan 403, anonymous 401). |
| WebSocket `/ws?matchId=&since=` with replay | done | pending deploy | Replay + live buffer, no gaps or duplicates; unit + smoke + browser reconnect flow. |
| Predictions (open over, locked on first ball, one per fan) | done | pending deploy | Scored when the over completes: exact bucket 10 pts, adjacent 3, else 0. |
| Leaderboard (current cycle) | done | pending deploy | Fresh table each cycle; broadcast after every scored over. |
| Chat with local blocklist + rate limit | done | pending deploy | 5 messages / 10 s per fan (429); abuse 422; live over WebSocket. |
| Ask the match (grounded answers) | done | pending deploy | 11 supported intents; unsupported questions refused; numbers computed in code from stored balls. |
| Groq commentary / moderation / intent (with key) | partial | not tested live | Code paths and fallbacks are complete and unit-tested; **no real Groq API call has been exercised yet** because no key was provided. |
| Groq-free fallback mode | done | pending deploy | Template commentary, local normalised blocklist, regex intent classifier, server-side re-validation of AI output. |
| Mobile-first UI, all states, keyboard, 360px audit | done | pending deploy | 360×800 and 1280×800 Playwright audits: no sideways scroll, 44px targets, labelled controls, one polite live region. |
| Phase 7 bonuses: PWA offline scorecard, voice ask | not started | not started | Only after phases 1–6 pass on the live link. |
| Public deployment (Render + Atlas) | blocked | not started | Needs the user's new public GitHub repo, Atlas URI, Groq key, Render account. |
| Redis fan-out for multiple instances | not started | not started | Optional G1, only after the above ships. |

## API notes and assumptions

The contract endpoints are implemented exactly as specified (see [ARCHITECTURE.md](ARCHITECTURE.md) and `server/src/routes/`):

| Endpoint | Auth | Notes |
|---|---|---|
| `GET /api/health` | — | `{"status":"ok"}`. |
| `POST /api/auth/signup` | — | `{email,password,name}` → `{token,user:{id,email,name,role}}`; role is always `fan`. |
| `POST /api/auth/login` | — | Same response shape. |
| `GET /api/matches` | — | `{matches:[{id:"demo",teams,cycle,innings,open,target,score,squads,...}]}`. |
| `GET /api/matches/:id/balls?since=<seq>` | — | All balls with `seq > since`, ascending. |
| `GET /ws?matchId=demo&since=<seq>` | — | Each ball is `{"type":"ball","seq":n,...}`. Also emits `commentary`, `state`, `leaderboard`, `chat`. |
| `POST /api/matches/:id/predictions` | fan | `{innings,over,bucket}`; 201 saved, 409 if the over is locked or already picked, 400 invalid. |
| `GET /api/matches/:id/leaderboard` | — | `{leaderboard:[{userId,name,points}]}` for the current cycle. |
| `POST /api/matches/:id/chat` | fan | `{text}` → 201 saved message; 422 abuse; 429 rate limit; 400 bad text. |
| `POST /api/matches/:id/ask` | fan | `{question}` → `{answer}`; 429 after 15 questions / minute. |
| `POST /api/matches/:id/simulate` | admin | Triggers the next delivery; fan 403, anonymous 401. |

Errors always use `{ "error": "message" }`.

Helper endpoints added for the UI (not in the contract, safe to ignore): `GET /api/config` (exposes demo login credentials only when `DEMO_LOGIN=true`), `GET /api/matches/:id/chat` (last 50 messages, oldest first), `GET /api/matches/:id/predictions/me` (the logged-in fan's picks for the current and open cycle).

Assumptions and choices worth knowing:

- **IDs and numbering.** `innings` and `over` are 1-based; `ball` is the legal ball being attempted (a wide repeats the ball number). `cycle` is a zero-based match counter and matches repeat three seeded scripts (`seed = cycle % 3`).
- **Single match.** Only `demo` exists; any other id returns `404 {"error":"Match not found."}` (and the WebSocket closes with code 1008).
- **One open over.** At any moment the server exposes exactly one predictable over, the next one not yet started. A pick is accepted only inside the same in-process mutex the simulator uses, so the first ball of an over cannot slip in between the check and the insert. Predictions are locked when the over's first ball is bowled.
- **Over score for predictions.** Total runs in the over including extras (`runs + extras`). Buckets: `0-5`, `6-10`, `11+`; exact = 10 pts, adjacent = 3, else 0.
- **Leaderboard is per cycle.** Each new simulated match starts a fresh table, so old picks cannot dominate. It lists up to 20 fans with at least one scored pick in the current cycle; ties are ordered by user id (earlier account first). The response also includes each row's `rank` and the current `cycle`.
- **Chat rate limit** (5 requests / 10 s per fan) is counted before moderation, so rejected abuse attempts also consume quota. Messages over 300 characters are 400. Stored chat messages expire after 2 days via a MongoDB TTL index.
- **Ask is deliberately narrow.** Supported intents: score, run rate, wickets, top scorer, top wicket-taker, a player's runs/wickets/fours/sixes, last over, last wicket. The LLM (when a key is present) only classifies intent; every number in the answer is computed from stored ball data. Anything about the future, weather, toss, other matches or players outside the two squads is refused with a fixed line.
- **AI is optional and never awaited in the ball loop.** Without `GROQ_API_KEY` commentary uses templates, moderation uses a normalised English/Hinglish blocklist, and intent uses regex. With a key, generated commentary is accepted only if it is one short line mentioning a player from the ball and every digit in it appears in that ball's own facts; the cache key is a hash of the ball facts and lines are generated one over per request (≥ 5 s apart, 10-minute cooldown on 429).
- **Retention.** The server keeps the last 5 cycles of balls and predictions; the client keeps the latest 200 balls in memory and resyncs from the REST baseline on a fresh load.

## Deploy (Render + Atlas)

Not done yet. When the accounts and secrets are ready:

1. Create a **new public GitHub repo** (after 21 Dec 2026) and push this project. No secrets are tracked; `.gitignore` excludes `.env`.
2. Create a free **MongoDB Atlas** cluster in Singapore, a database user with a strong password, and allow network access `0.0.0.0/0` (Render free IPs change).
3. On **Render**: New → Web Service → connect the repo → region Singapore → build `npm run build` → start `npm start` → health check `/api/health` → Free plan. Add env vars: `MONGODB_URI`, `JWT_SECRET`, `GROQ_API_KEY`, `GROQ_MODEL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`.
4. Run `node scripts/smoke.mjs https://<your-app>.onrender.com` and open the link in an incognito phone window.
5. Add a free UptimeRobot HTTP monitor on `/api/health` every 5 minutes so the free service does not sleep.

## Next steps

To take this from local to a live link (and finish Phases 2 and 8), the following are needed — none of them exist yet:

1. A **new public GitHub repository** created after 21 December 2026, and push access (or you push this repo yourself).
2. **Secrets pasted by you into `.env`** (local) and later into Render's dashboard — never into chat and never committed: `MONGODB_URI` (Atlas free tier, Singapore region) and `GROQ_API_KEY`.
3. Production **`ADMIN_EMAIL` / `ADMIN_PASSWORD`** (the public demo fan login above is already approved and documented).
4. Your **Render account actions** (New Web Service, connect repo, env vars) — follow [Deploy](#deploy-render--atlas) and `docs/learn/phase-2.md`.
5. After deploy: run `node scripts/smoke.mjs https://<app>` against the live URL, verify AI with the real key, add the UptimeRobot monitor, and submit before **Sun 27 Dec 2026, 11:59 PM IST**.

## AI usage log

- **Phase 1 (scaffold, config, DB, auth):** AI coding assistant wrote the scaffold, auth routes, validation and tests from the skill's contract; no runtime AI calls.
- **Phase 2 (deploy):** not performed yet — waiting on the user's repo, Atlas URI, Groq key and Render account.
- **Phase 3 (simulator, realtime, replay):** AI coding assistant implemented the simulator, hub, replay ordering and tested it with the provided smoke script; no runtime AI calls.
- **Phase 4 (predictions, leaderboard, chat):** AI coding assistant implemented the mutex-protected prediction lock, per-cycle leaderboard and rate-limited chat; no runtime AI calls.
- **Phase 5 (Groq commentary, ask, moderation):** AI coding assistant wrote server-side Groq calls with timeouts, validation of generated lines, intent-only classification and local fallbacks; the HTTP request/response and 429 cooldown path are tested against a local stub, but runtime Groq was not exercised because no API key was available.
- **Phase 6 (UI):** AI coding assistant built the React client and its accessibility/360px audit scripts; no runtime AI calls in the browser (all AI stays on the server).
- **Phase 7 (bonus PWA / voice):** not started.
- **Phase 8 (docs, live test):** AI coding assistant drafted these docs; live deploy test is still pending.

## Docs

- [Screenshots](docs/screenshots/index.html) — 41 frames of every state at 360×800 and 1280×800 (open the HTML file in any browser).
- [ARCHITECTURE.md](ARCHITECTURE.md) — diagram, data model, ball flow, replay, locking, AI grounding, trade-offs, scaling.
- [docs/learn/interview.md](docs/learn/interview.md) — walkthrough Q&A to prepare for the interview.
- `docs/learn/phase-1.md` … `phase-6.md` — plain-language notes per phase.
- [PROGRESS.md](PROGRESS.md) — phase gates, evidence, decisions, next steps.
