import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb } from '../db.js';
import { publicUser, signToken } from '../lib/auth.js';
import { limitRequests } from '../lib/rate.js';
import { cleanText, isEmail } from '../lib/validate.js';

export const authRouter = Router();

const BCRYPT_ROUNDS = 11;
const signupLimit = limitRequests((req) => req.ip, 20, 10 * 60 * 1000);
const loginLimit = limitRequests((req) => `${req.ip}:${String(req.body?.email ?? '').toLowerCase()}`, 20, 10 * 60 * 1000);

authRouter.post('/signup', signupLimit, async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string') {
    return res.status(400).json({ error: 'Name, email and password are required.' });
  }
  const cleanName = cleanText(name);
  const cleanEmail = email.trim().toLowerCase();
  if (cleanName.length < 2 || cleanName.length > 60) {
    return res.status(400).json({ error: 'Name must be between 2 and 60 characters.' });
  }
  if (!isEmail(cleanEmail)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
  }
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const doc = {
    email: cleanEmail,
    name: cleanName,
    passwordHash,
    role: 'fan',
    createdAt: new Date(),
  };
  try {
    const result = await getDb().collection('users').insertOne(doc);
    doc._id = result.insertedId;
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    throw error;
  }
  return res.status(201).json({ token: signToken(doc), user: publicUser(doc) });
});

authRouter.post('/login', loginLimit, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const user = await getDb().collection('users').findOne({ email: email.trim().toLowerCase() });
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!ok) return res.status(401).json({ error: 'Invalid email or password.' });
  return res.json({ token: signToken(user), user: publicUser(user) });
});
