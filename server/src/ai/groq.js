// Thin server-side Groq client. Every call is optional: null means "use the
// deterministic fallback". A 429 opens a shared 10-minute circuit breaker.
export function createGroqClient({ apiKey, model, baseUrl, fetchImpl = fetch, cooldownMs = 10 * 60 * 1000 }) {
  let cooldownUntil = 0;

  async function chat({
    system, user, maxTokens = 500, temperature = 0.2, timeoutMs = 8000,
  }) {
    if (!apiKey || Date.now() < cooldownUntil) return null;
    try {
      const res = await fetchImpl(baseUrl, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          reasoning_effort: 'low',
          max_completion_tokens: maxTokens,
          temperature,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 429) {
        cooldownUntil = Date.now() + cooldownMs;
        return null;
      }
      if (!res.ok) return null;
      const data = await res.json();
      const message = data?.choices?.[0]?.message;
      const content = typeof message?.content === 'string' ? message.content.trim() : '';
      if (content) return content;
      // Some reasoning models occasionally place the answer in reasoning when
      // content is empty; only use it when it contains parseable JSON.
      const reasoning = typeof message?.reasoning === 'string' ? message.reasoning.trim() : '';
      if (reasoning) {
        try { extractJson(reasoning); return reasoning; } catch { return null; }
      }
      return null;
    } catch {
      return null;
    }
  }

  return {
    available: Boolean(apiKey),
    chat,
    inCooldown: () => Date.now() < cooldownUntil,
    cooldownUntil: () => cooldownUntil,
  };
}

export function extractJson(text) {
  if (typeof text !== 'string') return null;
  const fenced = text.replace(/```(?:json)?/gi, '').trim();
  const starts = ['{', '['].map((ch) => fenced.indexOf(ch)).filter((i) => i >= 0);
  if (!starts.length) return null;
  const start = Math.min(...starts);
  const open = fenced[start];
  const close = open === '{' ? '}' : ']';
  const end = fenced.lastIndexOf(close);
  if (end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1));
  } catch {
    return null;
  }
}
