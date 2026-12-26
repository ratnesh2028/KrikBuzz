import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createGroqClient, extractJson } from '../src/ai/groq.js';

// Exercises the real HTTP/fetch path of the server-side Groq client against a
// local OpenAI-compatible stub. No external key or network access required.
async function startStub(handler) {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    handler({ req, body, res });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}/chat/completions`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('Groq client sends the expected request and parses the reply', async () => {
  const seen = [];
  const stub = await startStub(({ req, body, res }) => {
    seen.push({ auth: req.headers.authorization, body });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      choices: [{ message: { content: '  {"intent":"score","player":null}  ' } }],
    }));
  });
  try {
    const client = createGroqClient({
      apiKey: 'test-key', model: 'test-model', baseUrl: stub.baseUrl,
    });
    assert.equal(client.available, true);
    const reply = await client.chat({
      system: 'classify', user: 'What is the score?', maxTokens: 120,
    });
    assert.equal(reply, '{"intent":"score","player":null}');
    assert.deepEqual(extractJson(reply), { intent: 'score', player: null });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].auth, 'Bearer test-key');
    assert.equal(seen[0].body.model, 'test-model');
    assert.equal(seen[0].body.max_completion_tokens, 120);
    assert.equal(seen[0].body.reasoning_effort, 'low');
    assert.deepEqual(seen[0].body.messages, [
      { role: 'system', content: 'classify' },
      { role: 'user', content: 'What is the score?' },
    ]);
  } finally {
    await stub.close();
  }
});

test('Groq client falls back cleanly on 429, errors and empty replies', async () => {
  let calls = 0;
  const stub = await startStub(({ res }) => {
    calls += 1;
    if (calls === 1) {
      res.writeHead(429);
      res.end(JSON.stringify({ error: 'rate_limit_exceeded' }));
    } else if (calls === 2) {
      res.writeHead(503);
      res.end(JSON.stringify({ error: 'unavailable' }));
    } else {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: '   ' } }] }));
    }
  });
  try {
    const client = createGroqClient({
      apiKey: 'test-key', model: 'test-model', baseUrl: stub.baseUrl,
      cooldownMs: 60 * 60 * 1000,
    });
    assert.equal(await client.chat({ system: 's', user: 'u' }), null);
    assert.equal(client.inCooldown(), true);
    // 429 opens a 10-minute-style circuit breaker: no further network calls.
    assert.equal(await client.chat({ system: 's', user: 'u' }), null);
    assert.equal(calls, 1);

    const noCooldown = createGroqClient({
      apiKey: 'test-key', model: 'test-model', baseUrl: stub.baseUrl,
    });
    assert.equal(await noCooldown.chat({ system: 's', user: 'u' }), null); // 503
    assert.equal(noCooldown.inCooldown(), false);
    assert.equal(await noCooldown.chat({ system: 's', user: 'u' }), null); // blank
    assert.equal(calls, 3);
  } finally {
    await stub.close();
  }
});

test('Groq client returns null when no key is configured', async () => {
  const client = createGroqClient({ apiKey: '', model: 'x', baseUrl: 'http://127.0.0.1:1' });
  assert.equal(client.available, false);
  assert.equal(await client.chat({ system: 's', user: 'u' }), null);
  assert.equal(extractJson('```json\n{"a":1}\n```').a, 1);
  assert.equal(extractJson('no json here'), null);
});
