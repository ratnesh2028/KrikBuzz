import http from 'node:http';
import { config } from './config.js';
import { closeDb, connectDb } from './db.js';
import { createGroqClient } from './ai/groq.js';
import { createModeration } from './ai/moderation.js';
import { createCommentaryService } from './ai/commentary.js';
import { createAskService } from './ai/ask.js';
import { createSimulator } from './sim/simulator.js';
import { attachHub, closeHub } from './realtime/hub.js';
import { getBallsSince } from './lib/balls.js';
import { seedAccounts } from './lib/seed.js';
import { createApp } from './app.js';

async function main() {
  const db = await connectDb(config.mongoUri);
  await seedAccounts(db);

  const groq = createGroqClient({
    apiKey: config.groq.apiKey,
    model: config.groq.model,
    baseUrl: config.groq.baseUrl,
  });
  const moderation = createModeration({ groq });
  const commentary = createCommentaryService({ db, groq });
  const simulator = createSimulator({ db, getCommentary: () => commentary });
  const askService = createAskService({ db, groq, simulator });

  await simulator.init();
  await commentary.init();

  const app = createApp({ db, simulator, moderation, askService });
  const server = http.createServer(app);
  attachHub(server, {
    getBallsSince: (matchId, since) => getBallsSince(db, matchId, since),
    getState: () => simulator.getState(),
  });

  try {
    await simulator.tick(); // deliver ball one immediately, then every 2500 ms
  } catch (error) {
    console.error('[sim] first delivery failed:', error);
  }
  commentary.warmAll();
  commentary.start();
  simulator.start();

  server.listen(config.port, '0.0.0.0', () => {
    console.log(`Krikbuzz Live listening on http://localhost:${config.port}`);
    console.log(`AI mode: ${groq.available ? `Groq (${config.groq.model})` : 'deterministic fallbacks'}`);
  });

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    console.log(`\n${signal} received, closing…`);
    simulator.stop();
    commentary.stop();
    closeHub();
    const force = setTimeout(() => process.exit(0), 4000);
    force.unref();
    server.close(async () => {
      await closeDb().catch(() => {});
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  console.error('Startup failed:', error?.message ?? error);
  process.exit(1);
});
