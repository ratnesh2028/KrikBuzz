# Phase 5 — Groq commentary, grounded Ask and moderation

**Status:** code complete and unit-tested locally; gate **partial**. The full smoke passes with `GROQ_API_KEY` unset (deterministic fallbacks). A real Groq call has **not** been exercised because no API key was available. When a key is added to `.env`, re-run the smoke and check commentary/AI answers before claiming live AI works.

## What was built

- `server/src/ai/groq.js` — one small server-side Groq client:
  - `fetch` POST to `https://api.groq.com/openai/v1/chat/completions` with the configured model (default `openai/gpt-oss-20b`), `reasoning_effort: "low"`, `max_completion_tokens`, `temperature` and `AbortSignal.timeout`.
  - Returns `null` on missing key, timeout, non-OK response, empty content or parse failure. A 429 opens a shared 10-minute circuit breaker.
  - `extractJson` pulls the first JSON object/array out of chatty or fenced model output.
  - The browser never calls Groq; the API key never leaves the server.
- **Commentary** (`server/src/ai/commentary.js`, `server/src/ai/facts.js`):
  - Every ball gets a template line immediately from its own fields (`"Zaid to Aman, FOUR."`), built before any AI work.
  - Cache key = SHA-1 of the ball facts (`innings, over, ball, batter, bowler, runs, extras, extraType, wicket`).
  - If the line is cached, the simulator uses it when storing the ball.
  - A background worker generates missing lines **one over per request** (JSON array, one line per ball), at least 5 s apart, warms all three seeds at boot, and stops for 10 minutes after a 429. It is never awaited by the ball loop.
  - A generated line is accepted only if `validAiLine` passes: one line, ≤ 160 chars, no newlines, mentions the ball's batter or bowler, and **every number in it appears in that ball's own facts**. Otherwise the template stays.
  - Accepted lines are saved in `commentary_cache`, stored on matching balls, and patched into the UI via a `commentary` WebSocket message.
- **Moderation** (`server/src/ai/moderation.js`): a normalised English + Hinglish whole-token blocklist runs first (case-folded, separators/leetspeak folded, repeated letters collapsed, phrase matching with padding so "class" is not "ass"). If the message is clean and Groq is available, the LLM returns strict JSON `{abusive}` with the message treated as data; malformed output or failures count as not abusive. Without a key only the local blocklist runs.
- **Ask** (`server/src/ai/askIntent.js`, `answerData.js`, `ask.js`):
  - `regexIntent` recognises 11 supported intents (score, run_rate, wickets, top_scorer, top_wicket_taker, player_runs, player_wickets, fours, sixes, last_over, last_wicket) and a guard list of unsupported topics (future/prediction, weather, toss, other matches, required run rate, strike rate, economy, partnership, injections, etc.).
  - If regex misses and Groq is available, the LLM only **classifies** into one whitelisted intent and optionally picks a player from the two squads. Anything else → `unsupported`.
  - `answerFromData` computes the answer text and every number from the stored balls of the current cycle. No LLM writes the answer.
  - `POST /api/matches/:id/ask` requires auth, rate-limits to 15 questions/minute per fan (429), and returns `{answer}`.

## How an Ask question flows

1. Fan asks "Who is the top scorer?" → auth → length/rate checks → `askService.ask`.
2. `classifyQuestion`: regex finds `top_scorer` immediately (no AI call).
3. The service loads the current cycle's balls, sorted by `seq`.
4. `answerFromData('top_scorer')` accumulates runs and balls per batter (wides excluded from balls faced) and returns e.g. `"Aman is the top scorer with 21 runs from 19 balls."`
5. For "Who will win?" the guard marks it unsupported and the route returns the fixed refusal: `"I can only answer from this match's ball data, for example the score, top scorer or wickets."`

## Why this way

LLMs are good at language and bad at arithmetic and honesty boundaries. So the model is only allowed to do language-shaped jobs (paraphrase a ball, label an intent, flag abuse), while code computes every stat from the database. The commentary validator and the intent whitelist make that split enforceable, and the templates/local blocklist/regex guarantee the app still works when Groq is missing or rate-limited.

## Gate evidence (run, not assumed)

- `npm test` → AI unit tests pass: regex intent classification, refusal guard, LLM whitelist validation, answers computed from stored balls, wicket answer excludes wides, commentary validation, local leetspeak/Hinglish moderation, moderation fallback, JSON extraction from fenced output.
- `node scripts/smoke.mjs http://127.0.0.1:3000` (with `GROQ_API_KEY` unset): `PASS ask answers Aman is the top scorer with 21 runs from 19 balls.` and `PASS ask refuses I can only answer from this match's ball data, for example the score, top scorer or wickets.` → **ALL PASSED**.
- Browser flow: Ask grounded answer rendered, "Who will win?" refused with no invented numbers.
- **Not yet done:** live Groq key test (commentary generation, moderation classifier, LLM intent fallback).
