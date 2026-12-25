# Contract (the graders' tests use this; keep names exact)

Public: health, matches, balls, leaderboard, WebSocket. Needs `Authorization: Bearer <token>`: predictions, chat, ask, simulate.

| Endpoint | Body | Response |
|---|---|---|
| GET /api/health | | `{"status":"ok"}` |
| POST /api/auth/signup | email,password,name | `{token,user:{id,email,name,role}}` |
| POST /api/auth/login | email,password | same |
| GET /api/matches | | `{matches:[{id:"demo",...}]}` * |
| GET /api/matches/:id/balls?since=<seq> | | `{balls:[...]}` all balls with seq > since, ascending |
| WS /ws?matchId=<id>&since=<seq> | | each ball: JSON with `"type":"ball"`, integer `seq` |
| POST /api/matches/:id/predictions | innings, over, bucket (`"0-5"`,`"6-10"`,`"11+"`) | saved prediction |
| GET /api/matches/:id/leaderboard | | `{leaderboard:[{userId,name,points}]}` * |
| POST /api/matches/:id/chat | text | saved message; 422 abuse; 429 rate limit |
| POST /api/matches/:id/ask | question | `{answer}` |
| POST /api/matches/:id/simulate | | admin only; fan 403, no token 401 |

`*` = shape not given in the brief; our choice. Document it in README.

Required requirements: M1 auth and roles (fan, admin) enforced on server. M2 every delivery stored with seq; runs, wickets, overs (LEGAL balls only), run rate exact. M3 fan-out under 1s; reconnect with last seq gets all missed balls in order before live ones. M4 predict next over's runs; locked once it starts; one per fan per over; 10 right bucket, 3 adjacent bucket; live leaderboard. M5 realtime chat, 5 messages per 10s, AI moderation (422). M6 one AI commentary line per ball from ball data only, never blocking the feed; ask answers from stored data, never invents a number, refuses the rest. M7 mobile UI, loading/empty/error states, keyboard and screen reader basics.
Good to have: G1 two instances via Redis. G2 AI innings summary with 3 highlights.
Bonus: wicket push notifications, offline PWA scorecard, voice ask.
Points: auth 10, data 12, realtime 20 (50 clients), predictions 15, chat 10, AI 18, engineering 15, bonus +30.
Assumptions to document: `over` and `innings` are 1-based; "3 for the next one" means an adjacent bucket.

Status codes: 400 bad input, 401 no/bad token, 403 wrong role, 404 unknown match, 409 duplicate or locked prediction. Errors are `{error:"message"}`.
