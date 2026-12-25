# Phase 2 — Deploy the skeleton

**Status: BLOCKED — not done.** The gate (live `/api/health` returns ok) can only pass once the user supplies accounts and secrets. This file records the exact plan so the step is quick when they arrive.

## What is needed from the user

1. A **new public GitHub repository** created after 21 December 2026 (the rules require a new repo; do not copy older code into it).
2. A MongoDB Atlas free-tier connection string (`MONGODB_URI`), ideally in the same region (Singapore).
3. A `GROQ_API_KEY` (optional for boot, needed for AI features) and a chosen `GROQ_MODEL`.
4. Production `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
5. Whether a public demo fan login may be shown in the README; if yes, `DEMO_EMAIL` / `DEMO_PASSWORD` and `DEMO_LOGIN=true`.
6. The user's Render account actions (create the web service, paste env vars).

Secrets must be pasted by the user into `.env` / the Render dashboard and never into chat or git.

## Planned deploy (one Render web service)

- Root scripts are already set:
  - `build`: `npm --prefix server ci && npm --prefix client ci --include=dev && npm --prefix client run build`
  - `start`: `node server/src/index.js`
- Express serves `client/dist` and falls back to `index.html` for non-API GET routes (middleware, not a `'*'` route); unknown `/api` paths return JSON 404.
- One `http.createServer(app)` carries both Express and the `ws` hub; the server listens on `0.0.0.0:$PORT`.
- Render: New → Web Service → connect repo → region Singapore → build `npm run build` → start `npm start` → health check `/api/health` → Free plan.
- Environment variables on Render: `MONGODB_URI`, `JWT_SECRET`, `GROQ_API_KEY`, `GROQ_MODEL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`.
- Atlas: allow network access `0.0.0.0/0` (Render free IPs change) with a strong database password.
- After the first deploy: run `node scripts/smoke.mjs https://<app>.onrender.com`, open the link in an incognito phone window, and add a free UptimeRobot monitor on `/api/health` every 5 minutes so the free instance does not sleep after 15 idle minutes.

## Why this way

Deploying a skeleton first (as the skill's Phase 2 asks) proves the build command, start command, env vars, Atlas connectivity and health check with the smallest possible app, so a deployment problem later cannot be confused with a bug in the simulator or UI.
