# UI: a match-day scoreboard, mobile first

## Look
- Page #F5F7FA, text #14213D, scoreboard panel #102A56 with white text, marigold #F2A900 for the live marker and primary button, four #0B6EF6, six #6D28D9, wicket #C81E3A.
- Font: Barlow Condensed for scores (tabular figures), Barlow for everything else, with system fallbacks.
- Exact tokens are in assets/theme.css and win over this list.
- The one memorable element: the "this over" strip of round ball chips, new chip pops in. Keep everything else quiet. No gradient washes, no grid of identical cards, no emoji icons.
- Tailwind with the colours defined as theme tokens. 8px spacing rhythm, 44px touch targets.

## Screens
Login/Signup, match list, match centre.
Match centre (360px): sticky scoreboard (teams, runs/wickets, overs, run rate, batters, bowler, this over) then tabs: Commentary, Predict, Leaderboard, Chat, Ask. At 1024px+: feed left, predict/leaderboard/chat in a right column.

## Behaviour
- One `useMatchSocket` hook: keeps lastSeq in a ref, reconnects with backoff (0.5s, 1s, 2s, 4s, max 8s) using `?since=lastSeq`, ignores balls with seq <= lastSeq, closes on unmount. Show "Live" / "Reconnecting" / "Offline".
- First load: fetch /balls, then connect with since = highest seq, so nothing is missed.
- WebSocket URL derived from location (wss on https).
- Keep only the latest ~200 balls in state. New cycle resets the scoreboard.
- Predict: three large buttons, shows which over, your pick, "Locked", points after.
- Every data area has loading (skeleton), empty (says what will appear) and error (what happened + Retry) states. Chat shows 422 and 429 messages next to the input and keeps the typed text.
- Logged out users can watch; predict/chat/ask ask them to log in.

## Accessibility
Semantic buttons/labels, visible focus, tab roles with arrow keys, `aria-live="polite"` on a short score summary only, chips have text labels (not colour only), respect prefers-reduced-motion, contrast AA.

## Gate
At 360px: no sideways scroll; keyboard alone can log in, predict and chat; turn network off and on and the feed catches up with no missing ball.

## Bonus
vite-plugin-pwa: cache app shell and the last scorecard (network first). Voice ask: browser SpeechRecognition, hide the button if unsupported.

## Start from assets/theme.css
Copy it in first. Every screen uses its classes. Install tailwindcss with @tailwindcss/vite.

## Match centre layout (360px)
```
+----------------------------------+  .board (sticky)
| Patna Pacers v Punjab    (o) Live|
| 142/4            14.2 ov         |  .score is the biggest thing on screen
| Run rate 9.91    Target (2nd inns)|
| Aman* 45(30)     Ravi 12(9)      |
| Gurpreet 2/24                    |
| This over: (1)(4)(W)(.)(6)       |  .chip row, scrolls sideways if extras
+----------------------------------+
| Feed | Predict | Table | Chat | Ask |  .tab
+----------------------------------+
| 14.2 (6)  Ravi to Aman, SIX.     |  chip + commentary, newest first
| End of over 14: 11 runs, 131/4   |  over separator
+----------------------------------+
```
Keep the sticky board under 40% of the screen height; hide the batter/bowler lines after scrolling on short screens.
Batter and bowler figures are computed from balls, never typed by hand.

## Screen details
- Match list: one large live card with both teams, current score and a "Watch live" button. No empty marketing hero.
- Login/signup: one centred form, visible labels, inline errors, show-password toggle, a "Use demo login" button if the user approved demo logins. Return to the match after login.
- Predict: "Over 15: how many runs?", three equal buttons (0-5, 6-10, 11+), then "You picked 6-10. Locks when the over starts." After scoring: "Over 15 had 11 runs. You got 3 points."
- Table: rank, name, points; highlight the signed-in fan.
- Chat: own messages aligned right; input fixed at the bottom of the tab; auto-scroll only if already at the bottom, else show "New messages".
- Ask: input plus 4 example question buttons, answers in a list.
- Wicket: the board flashes the wicket colour once and a short banner names the batter.

## Polish pass (after all features work)
Take screenshots at 360px and 1280px of every screen and every state. Ask the user to look at them (you may not judge images well). Fix: misalignment, text overflow with long names, layout jumping when a ball arrives, inconsistent spacing, unstyled default controls, console errors. Add page title, favicon, theme-color and a friendly 404.
