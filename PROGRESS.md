# Krikbuzz Live — progress log

Updated: 2026-12-25

## Environment
- Workspace had no Node, Git, or MongoDB on PATH. Installed Git via winget and used a local Node 24.24.0 toolchain; a local MongoDB 8.3 binary is used for development only (not committed).
- The `krikbuzz-live-build` skill is installed in `.opencode/skills/krikbuzz-live-build/`.
- No public GitHub repo, Atlas URI, Groq key, or Render account access has been provided yet. The app is built to run locally with safe AI fallbacks first.

## Phase status
| Phase | Status | Gate evidence |
|---|---|---|
| 1 — Scaffold, auth, DB, engine | In progress | — |
| 2 — Deploy skeleton | Blocked on user accounts/secrets | — |
| 3 — Simulator, balls, WebSocket, simulate | Not started | — |
| 4 — Predictions, leaderboard, chat | Not started | — |
| 5 — Groq commentary, ask, moderation | Not started | — |
| 6 — UI and accessibility | Not started | — |
| 7 — Bonus PWA / voice | Not started | — |
| 8 — Docs and submission | Not started | — |

## Decisions made
- `over` and `innings` are 1-based. A prediction is accepted only for the server's one `open` over; the server checks this inside the same in-process lock used by the simulator tick.
- Cycles are zero-based internally (seed = `cycle % 3`); API clients can treat `cycle` as an opaque integer.
- Leaderboard is for the current cycle so each simulated match starts a fresh table. This is documented in README.
- Demo login is configurable by env (`DEMO_LOGIN=true` + demo credentials). It is enabled only for local development until the user approves public demo logins.

## Next
1. Finish phase 1 files and run engine tests + auth curl checks.
2. Build simulator/realtime and run smoke.
3. Build UI.
