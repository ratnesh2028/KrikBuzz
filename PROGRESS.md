# Krikbuzz Live — progress log

Updated: 2026-12-26

## Environment
- Workspace had no Node, Git on PATH or MongoDB running. Local build uses portable Node 24.24.0 and Git (winget); a local MongoDB 8.3 binary runs for development only (not committed).
- The `krikbuzz-live-build` skill is installed in `.opencode/skills/krikbuzz-live-build/`.
- `.env` (git-ignored) points at local MongoDB and enables the approved public demo fan login.
- No public GitHub repo, Atlas URI, Groq key or Render access exists yet. The app is served through an ephemeral public HTTPS Cloudflare tunnel (`cloudflared`) from this machine, which passes the full smoke suite and browser flows but is **not** a permanent Render deployment. No real Groq call has been made.

## Phase status

| Phase | Status | Gate evidence |
|---|---|---|
| 1 — Scaffold, config, DB, auth + roles, engine | **Done locally** | `npm test` → 27/27 pass (engine + server + client + Groq HTTP stub tests). `scripts/smoke.mjs` → `PASS signup`, `PASS cannot self-assign admin`, `PASS login`. |
| 2 — Deploy skeleton to Render | **Blocked on user inputs** | Needs new public GitHub repo, Atlas `MONGODB_URI`, `GROQ_API_KEY`, admin + demo credentials, Render account actions. Steps in `docs/learn/phase-2.md` and README. |
| 3 — Simulator, ball storage, matches/balls routes, WebSocket replay, admin simulate | **Done locally** | Smoke: `PASS simulate: fan gets 403`, `PASS simulate: anonymous gets 401`, `PASS balls exist, in order`, `PASS 50 clients each get 2+ balls`, `PASS no gaps or duplicates`, `PASS replay starts at since+1, no gap`. Browser offline/reconnect flow: 3 missed balls caught up, no gaps/duplicates. |
| 4 — Predictions, leaderboard, chat (rate limit + local blocklist) | **Done locally** | Smoke: `PASS prediction saved (201)`, `PASS no double prediction`, `PASS past over locked`, `PASS leaderboard`, `PASS chat ok`, `PASS abuse 422`, `PASS rate limit 429`. Browser flow verified scored pick, leaderboard row, 422/429 keeping typed text. |
| 5 — Groq commentary, grounded Ask, moderation | **Partial** | Full smoke passes with `GROQ_API_KEY` unset → fallbacks: `PASS ask answers …`, `PASS ask refuses …`, `ALL PASSED`. AI unit + local Groq-HTTP-stub tests pass (request shape, parsing, 429 cooldown). **Live Groq calls not yet tested** (no key). |
| 6 — React UI, mobile, accessibility | **Done locally + public HTTPS tunnel** | `npm run build --prefix client` OK. Playwright at 360×800 and 1280×800: 41 screenshots, 0 audit issues (no sideways scroll at 360, 44px targets, labelled controls, no duplicate ids, one polite live region, board 242px ≈ 30% of 360×800 viewport), 0 unexpected console/page errors. 4 scripted flows pass locally and again over a public HTTPS tunnel (fan journey, offline/reconnect, API error + retry, keyboard-only). |
| 7 — Bonus: PWA offline scorecard, voice Ask | **Not started** | Only after phases 1–6 pass on the live link; needs user go-ahead. |
| 8 — Docs, live test, submission checklist | **Docs drafted; live test pending** | README, ARCHITECTURE, `docs/learn/phase-1..6.md`, `docs/learn/interview.md`, 3-line description written. Live smoke test, public repo and submission remain blocked on Phase 2 inputs. |

## Commands used for gates (local)

- `npm test` → 27 tests, 27 pass, 0 fail (server + client + Groq HTTP stub).
- `node server/src/index.js` → "Krikbuzz Live listening on http://localhost:3000 / AI mode: deterministic fallbacks".
- `node scripts/smoke.mjs http://127.0.0.1:3000` and `node scripts/smoke.mjs https://<tunnel>.trycloudflare.com` → 20 PASS lines, `ALL PASSED`.
- Playwright flows (`flow-main.mjs`, temporary, not committed) → `FLOWS COMPLETE`, exit 0, 5 expected network console errors (422, 429, `net::ERR_FAILED`), 0 unexpected — both locally and over the public HTTPS tunnel.
- Playwright screenshot/audit pass (`final-shots.mjs`, temporary) → 41 PNGs, every audit OK, 0 unexpected console/page issues.
- `npm run build --prefix client` → Vite production build OK (~0.2–0.4 s).

## Decisions made
- `over` and `innings` are 1-based; `cycle` is zero-based internally (`seed = cycle % 3`); keep `cycle` opaque on the client.
- The server exposes exactly one `open` over. Prediction admission and the simulator tick share one in-process mutex (`server/src/lib/mutex.js`), so a pick cannot land after the first ball. A unique index `(matchId, cycle, innings, over, userId)` backs it up.
- Leaderboard is for the current cycle only (fresh table per simulated match), top 20, scored picks only; ties by user id. Documented in README.
- Chat rate limit is 5 requests / 10 s per fan, checked before moderation (so rejected abuse attempts consume quota). Ask limit 15/min. Both in-memory.
- Demo login is env-controlled (`DEMO_LOGIN=true` + `DEMO_EMAIL`/`DEMO_PASSWORD`, exposed via `/api/config`). The owner approved publishing demo fan `demo@krikbuzz.local` / `DemoFan!2026` on 25 Dec 2026; it is documented in README and enabled locally.
- AI is optional everywhere. Without `GROQ_API_KEY`: template commentary, local normalised blocklist, regex intent classifier, fixed refusal. With a key, commentary lines are validated against ball facts; Ask answers are always computed by code.
- UI layout: < 1024px shows all 5 tabs (Commentary, Predict, Leaderboard, Chat, Ask); ≥ 1024px shows the feed on the left and a 4-tab side column (Predict selected when the feed is active). Panels stay mounted with `hidden` so text/picks survive tab switches.
- Client keeps the latest 200 balls in memory (`MAX_BALLS = 200`); reconnect is verified within that window.
- Extra helper endpoints beyond the contract: `GET /api/config`, `GET /api/matches/:id/chat`, `GET /api/matches/:id/predictions/me`. Contract endpoints and shapes are unchanged.
- The scoreboard's wicket banner resets on `cycle` change and is triggered from ball primitives so late commentary updates never re-flash it. Ask answers scroll just enough to stay clear of the sticky board.

## Open problems / known limits
- **Blocked on user credentials/accounts:** new public GitHub repo (created after 21 Dec 2026), MongoDB Atlas `MONGODB_URI`, `GROQ_API_KEY`, production `ADMIN_EMAIL`/`ADMIN_PASSWORD`, and Render account steps. No credentials, tokens or authenticated browser sessions exist on this machine, so these cannot be created without the user signing in or pasting secrets.
- Not deployed yet; live link, Render env vars, Atlas network access, UptimeRobot monitor and live `scripts/smoke.mjs` run all remain.
- Real Groq API calls (commentary generation, LLM moderation, LLM intent) are untested without a key; only fallback mode has been exercised.
- Single-process design: simulator, mutex, rooms, rate limits and replay state are in memory; not multi-instance. Redis (G1) is intentionally deferred until after the mandatory phases pass live.
- Phase 7 bonuses (PWA offline scorecard, voice Ask) not started.
- Browser E2E and audit scripts live in a temp folder and are not part of the repo; only unit tests for server and pure client helpers are committed.
- Local dev DB contains manual QA users/messages; irrelevant to production, which starts from a fresh Atlas database.

## Next
1. User signs in to GitHub/Render/Atlas/Groq and provides the Phase 2 inputs (secrets pasted by the user into `.env` / Render, not chat).
2. Create the new public GitHub repo (after 21 Dec), push this clean secret-free repo.
3. Create Atlas cluster (Singapore, user, network access 0.0.0.0/0), create Render web service (Singapore, free, build `npm run build`, start `npm start`, health `/api/health`, env vars), deploy.
4. Run `node scripts/smoke.mjs https://<app>.onrender.com` and open the link incognito on a phone; verify live AI with the key; add an UptimeRobot monitor.
5. Complete the submission checklist in `.opencode/skills/krikbuzz-live-build/references/deploy-submit.md`, quiz the user using `docs/learn/interview.md`, and submit hours before Sun 27 Dec 2026, 11:59 PM IST.
6. Only after live pass, if the user asks: Phase 7 bonuses (PWA offline scorecard, voice Ask) and Redis (G1).
