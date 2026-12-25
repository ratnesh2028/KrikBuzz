// Pure role guard, kept separate so it can be tested without boot config.
export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access is required.' });
  }
  return next();
}
