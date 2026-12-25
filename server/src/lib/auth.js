import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { config } from '../config.js';
import { getDb } from '../db.js';

export const publicUser = (user) => ({
  id: user._id.toString(),
  email: user.email,
  name: user.name,
  role: user.role,
});

export function signToken(user) {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    subject: user._id.toString(),
    expiresIn: '7d',
  });
}

function bearer(req) {
  const header = req.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

export async function requireAuth(req, res, next) {
  try {
    const token = bearer(req);
    if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
    const payload = jwt.verify(token, config.jwtSecret);
    if (typeof payload !== 'object' || typeof payload.sub !== 'string' || !ObjectId.isValid(payload.sub)) {
      return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
    }
    const user = await getDb().collection('users').findOne({ _id: new ObjectId(payload.sub) });
    if (!user) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    req.user = publicUser(user);
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
}
