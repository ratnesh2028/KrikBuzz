---
name: krikbuzz-live-build
description: Build, test and deploy Krikbuzz Live (live cricket match centre with AI) for India AI Open Round 2, using React, Express, ws, MongoDB, Groq and Render. Use for ANY task in this project, including "build the project", "continue", fixing bugs, UI work, deployment and submission.
---

# Krikbuzz Live build

Deadline: **Sun 27 Dec 2026, 11:59 PM IST**. Late = rejected. Mandatory items score only if they work on the LIVE link.

## Read first
| File | When |
|---|---|
| references/contract.md | Before any API or WebSocket code. Names and shapes are fixed. |
| references/backend.md | Phases 1-4 |
| references/ai.md | Phase 5 |
| references/ui.md | Phase 6 |
| references/deploy-submit.md | Phases 2, 8 |

## How you work (follow exactly)
1. At the start of every session read `PROGRESS.md` in the repo root. Create it if missing. Update it after each phase: done, next, open problems.
2. Do ONE phase at a time. Finish its gate before the next. A gate passes only if you ran the command and saw the output. Never say something works without running it.
3. Small files (under ~200 lines), one job each. Plain JavaScript, ES modules. No TypeScript, no Socket.IO, no extra libraries without a reason.
4. Unsure about a library API or version? Check `node_modules` or official docs. Do not guess. Install current stable versions.
5. Same error twice: stop, read the whole error, add a log, state the cause, then fix. After 3 failed tries, ask the user.
6. Commit after each passing gate with a clear message. Never commit `.env`, keys or connection strings. Write `.gitignore` before the first commit. Never fake commit history.
7. After each phase write `docs/learn/phase-N.md`: what was built, how data flows, one "why this way". The user is interviewed on the code and must understand every line. Explain it to them in simple words.
8. Add one line per phase to the AI usage log in README.

## Ask the user (do not invent these)
Ask when you reach the step that needs it, all of that step's items in one message:
- A NEW public GitHub repo created after 21 Dec (the rules require it). Do not copy older code into it.
- `MONGODB_URI` (Atlas free) and `GROQ_API_KEY`. Tell the user to paste them into `.env` themselves, not into chat.
- Admin email/password and a demo fan login, and whether demo logins may appear in the public README.
- Render account actions (you give exact clicks).
- The full rules page or problem statement if anything in contract.md seems unclear.
If a choice is small and reversible, pick one, note it in PROGRESS.md, continue.

## Folder layout
```
package.json            root: build + start scripts
server/src/{index.js,config.js,db.js}
server/src/{models,routes,realtime,sim,ai,lib}/
server/test/
client/src/{pages,components,hooks,api}/
scripts/smoke.mjs       copy from this skill
docs/learn/
README.md ARCHITECTURE.md .env.example PROGRESS.md
```

## Phases and gates
| # | Build | Gate |
|---|---|---|
| 1 | Scaffold, config, DB, `/api/health`, auth + roles. Copy `assets/engine.js` to `server/src/lib/` and `assets/engine.test.js` to `server/test/` | `node --test server/test` passes; signup and login work with curl |
| 2 | Deploy this skeleton to Render NOW | Live `/api/health` returns ok |
| 3 | Simulator, ball storage, matches and balls routes, WebSocket with replay, simulate (admin) | `node scripts/smoke.mjs <url>` realtime section passes |
| 4 | Predictions, leaderboard, chat with rate limit and local blocklist | smoke prediction and chat sections pass |
| 5 | Groq: commentary, ask, moderation | full smoke passes, also with GROQ_API_KEY removed (fallbacks) |
| 6 | UI (all states, mobile, accessibility) | checklist in ui.md on a 360px screen |
| 7 | Bonus: PWA offline scorecard, voice ask. Only if 1-6 pass LIVE | works on live link |
| 8 | Docs, live test, submission checklist | deploy-submit.md checklist complete |

Deploy again after every phase. **Redis (G1) comes only after everything above is deployed and passing**, when the user asks; see backend.md.
If time runs short, drop Phase 7, never tests of mandatory items or docs.
