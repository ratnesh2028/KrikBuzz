import { WebSocketServer } from 'ws';

const rooms = new Map(); // matchId -> Set<{ ws, buffer }>
let wss = null;
let heartbeat = null;

const sendRaw = (ws, message) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(message));
};

// Replay-safe hub: a socket joins its room BEFORE the database replay query,
// so live balls that happen during replay are buffered and sent afterwards.
export function attachHub(server, { getBallsSince, getState }) {
  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', async (ws, req) => {
    try {
      const q = new URL(req.url, 'http://x').searchParams;
      const matchId = q.get('matchId') || 'demo';
      if (matchId !== 'demo') {
        ws.close(1008, 'Unknown match');
        return;
      }
      const client = { ws, buffer: [] };
      if (!rooms.has(matchId)) rooms.set(matchId, new Set());
      rooms.get(matchId).add(client);
      ws.isAlive = true;
      ws.on('pong', () => { ws.isAlive = true; });
      ws.on('close', () => {
        rooms.get(matchId)?.delete(client);
        if (rooms.get(matchId)?.size === 0) rooms.delete(matchId);
      });
      ws.on('error', () => ws.close());

      let last = Math.max(0, Math.trunc(Number(q.get('since')) || 0));
      if (q.has('since')) {
        const missed = await getBallsSince(matchId, last);
        for (const ball of missed) {
          if (ws.readyState !== 1) return;
          sendRaw(ws, ball);
          last = Math.max(last, ball.seq);
        }
      }
      // No await between this loop and clearing the buffer.
      for (const msg of client.buffer) {
        if (msg.type !== 'ball' || msg.seq > last) sendRaw(ws, msg);
      }
      client.buffer = null;
      sendRaw(ws, { ...getState(), type: 'state' });
    } catch {
      try { ws.close(1011); } catch { /* already closed */ }
    }
  });

  heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false;
      ws.ping();
    }
  }, 30000);
  heartbeat.unref?.();
  return wss;
}

export function broadcast(matchId, message) {
  const room = rooms.get(matchId);
  if (!room) return;
  const payload = JSON.stringify(message);
  for (const client of room) {
    if (client.buffer) client.buffer.push(message);
    else if (client.ws.readyState === 1) client.ws.send(payload);
  }
}

export function closeHub() {
  if (heartbeat) clearInterval(heartbeat);
  heartbeat = null;
  if (wss) wss.close();
  wss = null;
  rooms.clear();
}
