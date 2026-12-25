# Deploy (one Render web service serves API, WebSocket and React build)
Root package.json:
```json
"scripts": {
  "build": "npm --prefix server ci && npm --prefix client ci --include=dev && npm --prefix client run build",
  "start": "node server/src/index.js"
}
```
- Express serves `client/dist`; non-API GET requests fall back to index.html using `app.use` middleware (not a `'*'` route). Unknown /api paths return JSON 404.
- Use one `http.createServer(app)` for Express and ws. Listen on `process.env.PORT`, host 0.0.0.0.
- Render: New Web Service, connect repo, region Singapore, build `npm run build`, start `npm start`, health check path `/api/health`, free plan. Env: MONGODB_URI, JWT_SECRET, GROQ_API_KEY, GROQ_MODEL, ADMIN_EMAIL, ADMIN_PASSWORD, NODE_ENV=production.
- Atlas: same region; network access 0.0.0.0/0 (Render free IPs change) with a strong DB password.
- Free service sleeps after 15 idle minutes: add an UptimeRobot (free) HTTP monitor on /api/health every 5 minutes. Keep only this one free service in the workspace (750 hours a month). Link must work until 31 Jan.
- After deploy: run `node scripts/smoke.mjs https://<app>` and open the link in an incognito window on a phone.

# README.md
What it is, live link, setup, .env.example, test logins, feature status table (done / partial / not done, honest), API notes and assumptions, AI usage log.
# ARCHITECTURE.md
Mermaid diagram, data model, ball flow, replay algorithm, prediction locking, AI grounding, trade-offs, what breaks at 100,000 fans.

# Walkthrough prep (write docs/learn/interview.md, quiz the user)
- Reconnect: client sends last seq; server joins it to the room first, buffers live balls, sends DB balls after seq, then the buffer without duplicates.
- No invented stats: LLM only picks an intent; code computes every number; commentary numbers are checked against ball data.
- At 100k fans first to break: the single Node process (sockets, memory, fan-out CPU) and its bandwidth; then DB reads during mass reconnect. Fixes: more instances with Redis pub/sub, cache recent balls in memory, backoff with random jitter, paid hosting.
Only claim what is really built.

# Submission checklist
- [ ] Public repo, created after 21 Dec, no secrets in history (`git log -p | grep -iE "gsk_|mongodb\+srv://"`)
- [ ] Live link works in incognito; full smoke passes on it
- [ ] README.md and ARCHITECTURE.md complete
- [ ] Endpoint names exactly as in contract.md
- [ ] 3-line description (max 600 characters) drafted for the user
- [ ] User understands the code and submits themselves, hours before the deadline (links lock)
