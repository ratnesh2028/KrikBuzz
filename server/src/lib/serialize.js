export const BALL_PROJECTION = {
  _id: 0, matchId: 0, key: 0, index: 0,
};

export function publicBall(ball) {
  return {
    type: 'ball',
    seq: ball.seq,
    cycle: ball.cycle,
    innings: ball.innings,
    over: ball.over,
    ball: ball.ball,
    batter: ball.batter,
    bowler: ball.bowler,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType ?? null,
    wicket: ball.wicket ?? null,
    commentary: ball.commentary,
    ts: ball.ts instanceof Date ? ball.ts.toISOString() : ball.ts,
  };
}

export function publicChat(chat) {
  return {
    type: 'chat',
    id: chat._id.toString(),
    userId: chat.userId.toString(),
    name: chat.name,
    text: chat.text,
    ts: chat.ts instanceof Date ? chat.ts.toISOString() : chat.ts,
  };
}
