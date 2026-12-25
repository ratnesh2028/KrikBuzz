import { publicBall } from './serialize.js';

export async function getBallsSince(db, matchId, since) {
  const docs = await db.collection('balls')
    .find({ matchId, seq: { $gt: since } })
    .sort({ seq: 1 })
    .project({ _id: 0, matchId: 0, key: 0, index: 0 })
    .toArray();
  return docs.map(publicBall);
}
