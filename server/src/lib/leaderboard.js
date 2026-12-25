// Leaderboard for one simulated match (cycle). Scored predictions only.
export async function buildLeaderboard(db, matchId, cycle, limit = 20) {
  const rows = await db.collection('predictions').aggregate([
    { $match: { matchId, cycle, points: { $ne: null } } },
    { $group: { _id: '$userId', points: { $sum: '$points' } } },
    { $sort: { points: -1, _id: 1 } },
    { $limit: limit },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        name: { $ifNull: [{ $arrayElemAt: ['$user.name', 0] }, 'Fan'] },
        points: 1,
      },
    },
  ]).toArray();
  return rows.map((row, index) => ({ rank: index + 1, ...row }));
}
