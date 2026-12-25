import { MongoClient } from 'mongodb';

let client = null;
let database = null;

export async function connectDb(uri) {
  if (database) return database;
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  database = client.db();
  await ensureIndexes(database);
  return database;
}

export function getDb() {
  if (!database) throw new Error('Database is not connected');
  return database;
}

export async function closeDb() {
  if (client) await client.close();
  client = null;
  database = null;
}

export async function ensureIndexes(db) {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('balls').createIndex({ matchId: 1, seq: 1 }, { unique: true }),
    db.collection('balls').createIndex({ matchId: 1, cycle: 1, innings: 1, seq: 1 }),
    db.collection('balls').createIndex({ matchId: 1, key: 1 }),
    db.collection('predictions').createIndex(
      { matchId: 1, cycle: 1, innings: 1, over: 1, userId: 1 },
      { unique: true },
    ),
    db.collection('predictions').createIndex({ matchId: 1, cycle: 1, userId: 1 }),
    db.collection('chats').createIndex({ ts: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 2 }),
    db.collection('chats').createIndex({ matchId: 1, ts: -1 }),
    db.collection('commentary_cache').createIndex({ key: 1 }, { unique: true }),
  ]);
}
