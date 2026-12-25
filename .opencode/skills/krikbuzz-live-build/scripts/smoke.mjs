// Usage: node scripts/smoke.mjs http://localhost:3000   (Node 22+)
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const wsBase = base.replace(/^http/, 'ws');
let failed = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(path, body, token) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function listen(since, ms) {
  return new Promise((resolve) => {
    const got = [];
    const ws = new WebSocket(`${wsBase}/ws?matchId=demo&since=${since}`);
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'ball') got.push({ seq: m.seq, at: Date.now() }); };
    ws.onerror = () => {};
    setTimeout(() => { ws.close(); resolve(got); }, ms);
  });
}
const contiguous = (list) => list.every((b, i) => i === 0 || b.seq === list[i - 1].seq + 1);

check('health', (await api('/api/health')).data.status === 'ok');
const email = `smoke${Date.now()}@test.dev`;
const signup = await api('/api/auth/signup', { email, password: 'Passw0rd!23', name: 'Smoke', role: 'admin' });
const token = signup.data.token;
check('signup', !!token);
check('cannot self-assign admin', signup.data.user?.role === 'fan');
check('login', !!(await api('/api/auth/login', { email, password: 'Passw0rd!23' })).data.token);
check('simulate: fan gets 403', (await api('/api/matches/demo/simulate', {}, token)).status === 403);
check('simulate: anonymous gets 401', (await api('/api/matches/demo/simulate', {})).status === 401);

const all = (await api('/api/matches/demo/balls?since=0')).data.balls ?? [];
check('balls exist, in order', all.length > 0 && contiguous(all), `(${all.length})`);
const last = all.at(-1)?.seq ?? 0;

const clients = await Promise.all(Array.from({ length: 50 }, () => listen(last, 9000)));
check('50 clients each get 2+ balls', clients.every((c) => c.length >= 2));
check('no gaps or duplicates', clients.every(contiguous));
const times = {};
for (const c of clients) for (const b of c.slice(1, -1)) (times[b.seq] ??= []).push(b.at);
const spread = Math.max(0, ...Object.values(times).map((t) => Math.max(...t) - Math.min(...t)));
check('spread between clients under 1s', spread < 1000, `(${spread} ms)`);
const since = clients[0].at(-1)?.seq ?? last;
await sleep(7000);
const replay = await listen(since, 4000);
check('replay starts at since+1, no gap', replay[0]?.seq === since + 1 && contiguous(replay) && replay.length >= 3);

const match = (await api('/api/matches')).data.matches?.find((m) => m.id === 'demo');
const open = match?.open;
if (open) {
  const pick = { innings: open.innings, over: open.over, bucket: '6-10' };
  const first = await api('/api/matches/demo/predictions', pick, token);
  const second = await api('/api/matches/demo/predictions', pick, token);
  check('prediction saved', first.status < 300, `(${first.status})`);
  check('no double prediction', second.status === 409);
  check('past over locked', (await api('/api/matches/demo/predictions', { ...pick, over: 0 }, token)).status >= 400);
} else check('matches exposes open over', false);
check('leaderboard', Array.isArray((await api('/api/matches/demo/leaderboard')).data.leaderboard));

check('chat ok', (await api('/api/matches/demo/chat', { text: 'What a shot!' }, token)).status < 300);
check('abuse 422', (await api('/api/matches/demo/chat', { text: 'you are a fucking idiot' }, token)).status === 422);
const burst = [];
for (let i = 0; i < 6; i++) burst.push((await api('/api/matches/demo/chat', { text: `go ${i}` }, token)).status);
check('rate limit 429', burst.includes(429));

const ask = await api('/api/matches/demo/ask', { question: 'Who is the top scorer?' }, token);
check('ask answers', typeof ask.data.answer === 'string' && /\d/.test(ask.data.answer), ask.data.answer);
const no = await api('/api/matches/demo/ask', { question: 'What will the weather be tomorrow?' }, token);
check('ask refuses', typeof no.data.answer === 'string' && !/\d/.test(no.data.answer), no.data.answer);
console.log(failed ? `${failed} failed` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
