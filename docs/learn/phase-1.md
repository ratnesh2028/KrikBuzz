# Phase 1 — Scaffold, config, database, auth and the cricket engine

**Status:** passed locally (2026-12-25).

## What was built

- Root `package.json` with `build`, `start`, `test`, `smoke` scripts; `server/` and `client/` each have their own `package.json`. Everything is plain JavaScript ES modules — no TypeScript.
- `server/src/config.js` reads `.env` once, refuses to boot without `JWT_SECRET` and `MONGODB_URI`, checks `PORT`, and requires `ADMIN_EMAIL`/`ADMIN_PASSWORD` to be set together.
- `server/src/db.js` connects to MongoDB and creates the indexes every other phase relies on (unique emails, unique ball `seq`, one prediction per fan per over, chat TTL, commentary cache key).
- `server/src/lib/engine.js` — copied from the skill's reference asset — is the pure cricket brain: `generateMatch(seed)`, `scoreboard(balls)`, `bucketOf`, `points`, `isLegal`, `createLimiter`. It has no database or network code, and can run in the browser too.
- Auth:
  - `POST /api/auth/signup` → always creates a `fan`, hashes the password with bcrypt (11 rounds), returns `{token, user}`.
  - `POST /api/auth/login` → compares the hash, returns the same shape.
  - `requireAuth` validates `Authorization: Bearer <token>` (JWT, 7 days) and puts `{id, email, name, role}` on `req.user`.
  - `requireAdmin` runs after `requireAuth`; it returns 403 for a fan. Signup never reads a role from the request, so nobody can promote themselves.
- `GET /api/health` returns `{"status":"ok"}` and is the Render health check.
- `server/src/lib/seed.js` seeds the admin account from env and (only when `DEMO_LOGIN=true`) a demo fan account at boot.

## How a login flows

1. The client sends `{email, password}` as JSON to `/api/auth/login`.
2. `server/src/routes/auth.js` validates the shapes, lowercases the email, looks up the user, and compares bcrypt hashes.
3. On success it signs a JWT containing `sub` (user id), `email`, `name`, `role` and returns `{token, user}`; on failure it returns `401 {"error":"Invalid email or password."}` without saying which field was wrong.
4. Later requests send `Authorization: Bearer <token>`. `requireAuth` verifies the signature and expiry and loads the role; protected routes never trust anything the client says about its own role.

## Why this way

The cricket rules live in one pure module with no I/O. The server, the unit tests and the React client all call the same functions, so "how many overs is 3 wides and 4 legal balls" has exactly one answer everywhere and can be tested in milliseconds without a database.

## Gate evidence (run, not assumed)

- `node --test server/test/*.test.js` → the engine tests passed (later included in `npm test`: 24 tests, 24 pass).
- Signup and login were exercised with real HTTP requests in `scripts/smoke.mjs` (PASS signup / login / cannot self-assign admin) against the local server on `http://127.0.0.1:3000`.
