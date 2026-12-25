import { createLimiter } from './engine.js';

// Small fixed-window limiter middleware, keyed per caller.
export function limitRequests(keyFor, max, windowMs) {
  const allowed = createLimiter(max, windowMs);
  return (req, res, next) => {
    const key = String(keyFor(req) ?? req.ip ?? 'unknown');
    if (allowed(key)) return next();
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
  };
}
