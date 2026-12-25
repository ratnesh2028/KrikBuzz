# Phase 6 — The React client: mobile-first, accessible, all states

**Status:** passed locally (2026-12-25) on 360×800 and 1280×800 browser audits. Live deploy pending Phase 2 inputs.

## What was built

- **Vite + React 19 + Tailwind CSS v4** client in `client/`. No TypeScript, no UI kit. Design tokens and component classes live in `client/src/index.css` (the skill's exact colours/typography, plus a shared `.btn` base since Tailwind v4 cannot `@apply` custom classes).
- **Routes** (`client/src/App.jsx`): `/` match list, `/login`, `/signup`, `/match/:matchId` (only `demo`; anything else is a friendly "Match not found" page), `*` 404.
- **API client** (`client/src/api/client.js`): `api(path, {method, body, signal})` adds the Bearer token, parses JSON, turns `{error}` responses into `Error` with `.status`, clears auth on 401, and turns network failures into a clear offline message. Auth state lives in `localStorage` + a custom event (`auth.jsx`).
- **Match page** (`client/src/pages/MatchPage.jsx`):
  - Boots from `GET /api/matches` (metadata) and `useMatchSocket` (balls + WebSocket). If either fails, an error panel with **Try again** replaces the board; a skeleton is shown while loading.
  - On phones: sticky navy scoreboard, all five tabs (Commentary, Predict, Leaderboard, Chat, Ask) with panels mounted but `hidden` so typed chat/prediction state survives tab switches.
  - On `lg` (1024px+): feed on the left, right column with four tabs (Predict, Leaderboard, Chat, Ask) — Predict selected when the URL tab is commentary.
  - The active tab, chat text/picks are reflected in `?tab=` so login redirects and deep links land back on the right panel.
- **One socket for the page** (`client/src/hooks/useMatchSocket.js`): REST baseline `GET /balls?since=0` → WebSocket `since=highestSeq`, 200-ball window in memory, reconnect backoff 0.5/1/2/4/8 s, `online`/`offline` listeners, dedupe by `seq`, `commentary` frames patch lines in place.
- **Scoreboard / "this over" strip** (`Scoreboard.jsx` + `client/src/lib/cricket.js`):
  - `buildBoardModel` derives everything from the ball window: score, overs (legal balls only), run rate, target/need line, batting pair and strike, current bowler, "this over" chips, latest commentary summary.
  - `buildBattingCard` replays the innings to find who is on strike, including a new batter who has not faced a ball yet (using the squad from `/api/matches`).
  - The board is sticky, compact on short/scrolled viewports, ~242 px tall on 360×800 (about 30% of the viewport). Wicket/four/six chips use text + colour (never colour alone) and carry `aria-label` text.
  - A new wicket flashes the board and shows an inline wicket banner *inside* the first board row (it never covers the team lines or chips); its trigger uses primitives (`newSeq`, `lastBallSeq`, `lastBallWicket`) so late commentary updates don't re-flash it, and it resets when the match cycle rolls over so an old match's wicket never appears in a new match.
  - One visually hidden `aria-live="polite"` element announces a short score summary per ball (e.g. "Zaid to Aman, FOUR. Patna Pacers 74/1 after 9.0 overs.").
- **Feed** (`FeedPanel.jsx`): newest-first ball list, over summaries ("End of over 3: 7 runs, 21/1") above their balls, innings band, new-ball highlight, empty and loading handling. Focusable region with an accessible label.
- **Tabs** (`TabBar.jsx`): `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`; Left/Right arrows wrap, Home/End jump, focus follows selection.
- **Predict** (`PredictPanel.jsx`): shows the open over and three big bucket buttons (44px+). Submitting keeps focus on the picked bucket, shows "You picked 6–10. Locks when the over starts.", disables double submits, and lists scored/older picks with points. If logged out it explains why and links to login that returns to the Predict tab.
- **Leaderboard** (`LeaderboardPanel.jsx`): table-like ranked list for the current cycle, highlights the logged-in fan with "YOU", updates live from the `leaderboard` WebSocket message, has loading/empty/error states and a retry.
- **Chat** (`ChatPanel.jsx`): loads the last 50 messages via REST, then appends live `chat` messages from the socket (deduped by id). The input keeps focus; Enter sends; one follow-up can be typed while a send is in flight and is queued. On 422 (abuse) or 429 (rate limit) the message stays in the box with the server's error and the submit button is re-enabled, so nothing typed is lost. Logged-out fans see a login link that returns to the Chat tab.
- **Ask** (`AskPanel.jsx`): question field + four example chips; answers render in a list with the asked question. After an answer arrives, focus moves to the new answer and the page scrolls the least amount that keeps the whole answer and the input visible below the sticky board. Unsupported questions show the server's refusal. Logged-out fans are invited to log in (return to Ask).
- **Header/auth/404**: `AppHeader` changes Log in / Sign up to the user's name and Log out; `AuthPage` handles login and signup with inline validation, server errors in an alert box, demo login button when `/api/config` exposes it, and a "Back to the match" link; `NotFoundPage` has a back-to-match-centre CTA.

## Why this way

The page is built around **one derived model** (`buildBoardModel`) and **one socket**. Scores, overs, "this over" chips, the batting card and the live summary are recomputed from the same ordered ball window the socket maintains, so there is no second source of truth in the UI that can drift from the server. The panels stay mounted behind `hidden`, which costs a little memory but keeps focus, typed chat text and in-flight requests intact when a fan switches tabs mid-over. Accessibility is treated as part of the model: every state uses text as well as colour, every control is a real button/link with a 44px target, and one polite live region carries the score instead of the whole board being announced.

## How data flows in the browser

1. `MatchPage` mounts → `useMatchSocket` fetches `/api/matches/demo/balls?since=0` and `/api/matches` fetches metadata (teams, squads, score).
2. Socket opens with `since=<highest seq>`; each `ball` frame is validated (`seq > lastSeq`) and appended.
3. `buildBoardModel(balls, meta, teams, squads, newSeq)` recomputes the board, feed and summary; `Scoreboard` and `FeedPanel` re-render.
4. `state` frames update the open over and cycle; `leaderboard` frames update the Leaderboard panel; `chat` frames update the Chat panel; `commentary` frames replace a ball's line in place.
5. Actions (predict, chat, ask) POST via `api()` and update their own panel; live updates for all fans arrive on the same socket.

## Gate evidence (run, not assumed)

- `npm run build --prefix client` → production build succeeds (Vite, ~0.2–0.4 s).
- `npm test` → includes 6 client tests for the pure helpers (scores with extras and legal-ball overs, ball labels/tones/aria, batting card strike/wicket/end-of-over, board model target/chase line/this over/summary, target fallback from ball data when meta is missing, newest-first feed with over summaries): 24/24 pass overall.
- Playwright audit at **360×800** and **1280×800** over 41 screenshots (21 at 360px, 20 at 1280px: home, login, login validation error, signup, 404, anonymous match tabs, loading skeleton, API error states, signed-in commentary/scrolled board/predict/picked/leaderboard/chat/ask-empty/ask-answer):
  - `scrollWidth === innerWidth` (360/1280) on every state, no element overflow.
  - No unnamed buttons/links, no duplicate ids, no unlabeled inputs, all enabled buttons/tabs ≥ 44px in both dimensions.
  - Board height 242 px at 360×800 (30% of viewport, target < 40%); 267 px at 1280×800.
  - Every match tab has exactly one polite live region with a short summary.
  - 0 unexpected console errors or page errors.
- Scripted end-to-end flows (Playwright, 360×800, exit 0):
  1. **Fan journey**: sign up → returned to match → predict open over → see scored result → leaderboard row with "YOU" → clean chat → abuse 422 keeps text → 429 keeps text → Ask grounded answer → "Who will win?" refused.
  2. **Offline/reconnect**: offline → 3 balls missed → online → all 3 caught up, no duplicates, no gaps in the retained window.
  3. **Error states**: match APIs blocked → error panel → Retry recovers; home APIs blocked → error panel → Retry recovers.
  4. **Keyboard only**: log in with Tab/Enter and return to `?tab=predict`, pick a bucket with Enter, switch tabs with arrow keys, send a chat message with the keyboard.
- Screenshots were reviewed visually by the assistant at 360px and 1280px for layout, legibility and overlap.

## Known limits (honest)

- Pure client logic (ball window, reconnect, focus fixes) is covered by Playwright scripts, not by a committed automated test suite; the committed client tests cover only the pure helpers in `lib/cricket.js`.
- Chat history (last 50) is reloaded on refresh, but Ask history is in-memory per tab.
- No dark mode, no multi-language UI, no service worker/PWA offline scorecard or voice Ask (those were Phase 7 bonuses, not started).
