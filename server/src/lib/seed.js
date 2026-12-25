import bcrypt from 'bcryptjs';
import { config } from '../config.js';

async function upsertAccount(db, { email, password, name, role }) {
  const users = db.collection('users');
  const existing = await users.findOne({ email });
  let passwordHash = existing?.passwordHash;
  if (!existing || !(await bcrypt.compare(password, passwordHash))) {
    passwordHash = await bcrypt.hash(password, 11);
  }
  const set = { email, passwordHash, role };
  const onInsert = { createdAt: new Date() };
  if (!existing) set.name = name;
  else if (role === 'admin' && !existing.name) set.name = name;
  await users.updateOne({ email }, { $set: set, $setOnInsert: onInsert }, { upsert: true });
}

export async function seedAccounts(db) {
  if (config.admin) {
    await upsertAccount(db, {
      email: config.admin.email,
      password: config.admin.password,
      name: 'Match Admin',
      role: 'admin',
    });
  }
  if (config.demoLogin) {
    await upsertAccount(db, {
      email: config.demoLogin.email,
      password: config.demoLogin.password,
      name: 'Demo Fan',
      role: 'fan',
    });
  }
}
