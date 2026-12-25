# Phase 4 — Predictions, leaderboard and moderated chat

**Status:** passed locally (2026-12-25). Live deploy pending Phase 2 inputs.

## What was built

### Predictions (`server/src/routes/predictions.js`)
- `POST /api/matches/:id/predictions` with `{innings, over, bucket}` where `bucket` is `0-5`, `6-10` or `11+`.
- Auth is required. Input shapes are validated (400). The pick is accepted (201) only for the server's single **open** over.
- Rejections: 409 if the over is already locked / past / not the open one, or if the fan already picked this over. Both messages are `{ "error": "..." }`.
- `GET /api/matches/:id/predictions/me` returns the logged-in fan's picks for the current and open cycle so the UI can show "You picked 6–10" and scored results.

### How prediction locking works
- The simulator adds `cycle:innings:over` to `state.locked` when the over's first ball is about to be inserted — inside the **same mutex** every tick runs in.
- The predictions route does its check **and** insert inside `simulator.withLock(...)`. Either the pick commits before the first ball of the over (accepted) or after (409); there is no gap between checking and inserting.
- A unique MongoDB index on `{matchId, cycle, innings, over, userId}` is the second line of defence; duplicate-key errors become 409.
- When a delivery completes an over, the simulator sums the stored balls of that over (`runs + extras`), sets `points` for each pick (exact bucket = 10, adjacent bucket = 3, otherwise 0), stores `lastScored`, rebuilds the leaderboard, and broadcasts both `leaderboard` and `state`.

### Leaderboard (`server/src/routes/matches.js`, `server/src/lib/leaderboard.js`)
- `GET /api/matches/:id/leaderboard` → `{leaderboard:[{userId,name,points,rank}], cycle}`.
- Aggregation over predictions of the **current cycle** with `points != null`, grouped by fan, summed, sorted by points desc then user id, limit 20; names joined from `users`.

### Chat (`server/src/routes/chat.js`)
- `GET /api/matches/:id/chat` returns the last 50 messages (helper for the UI; the contract's `POST` is unchanged).
- `POST /api/matches/:id/chat` with `{text}`:
  1. `requireAuth` (401)
  2. trim and length check 1–300 (400)
  3. rate limit: 5 requests per 10 s per user (429) — checked **before** moderation, so rejected abuse attempts also count
  4. moderation: local normalised blocklist + optional Groq classifier (422 on abuse)
  5. insert into `chats` (2-day TTL index) and broadcast `{type:"chat", ...}` to the room
  6. respond `201 {chat}`

## Why this way

The one thing that would make predictions unfair is letting a pick land after the first ball of an over. Using the simulator's own lock for both the tick and the prediction write makes "check" and "insert" a single atomic step without needing a separate transaction, and the unique index still protects the rule if the code path ever changes. Scoring from stored balls (not from a counter) keeps the points consistent with what fans actually saw.

## Gate evidence (run, not assumed)

`node scripts/smoke.mjs http://127.0.0.1:3000`:
- `PASS prediction saved (201)`
- `PASS no double prediction`
- `PASS past over locked`
- `PASS leaderboard`
- `PASS chat ok`
- `PASS abuse 422`
- `PASS rate limit 429`

Browser flow (Playwright, 360×800): fan signed up → predicted the open over → after the over finished the page showed "Over 9 had 12 runs…", the leaderboard showed the fan's row with "YOU" and points; chat rendered the sent message; an abusive message and the 6th rapid message showed the 422 and 429 errors while keeping the typed text so nothing was lost.
