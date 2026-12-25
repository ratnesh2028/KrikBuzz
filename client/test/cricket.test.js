import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ballAria, ballLabel, ballTone, buildBattingCard, buildBoardModel, buildFeedItems, scoreboard,
} from '../src/lib/cricket.js';

function ball(seq, over, ballNumber, fields = {}) {
  return {
    type: 'ball',
    seq,
    cycle: 0,
    innings: 1,
    over,
    ball: ballNumber,
    batter: 'Aman',
    bowler: 'Sameer',
    runs: 0,
    extras: 0,
    extraType: null,
    wicket: null,
    commentary: 'Sameer to Aman, no run.',
    ...fields,
  };
}

test('scoreboard counts runs with extras and only legal balls for overs', () => {
  const balls = [
    ball(1, 1, 1, { runs: 1 }),
    ball(2, 1, 1, { runs: 0, extras: 1, extraType: 'wide' }),
    ball(3, 1, 2, { runs: 4 }),
    ball(4, 1, 2, { runs: 0, extras: 1, extraType: 'noball' }),
    ball(5, 1, 3, { runs: 0, wicket: { playerOut: 'Aman', kind: 'bowled' } }),
  ];
  assert.deepEqual(scoreboard(balls), {
    runs: 7, wickets: 1, overs: '0.3', runRate: 14,
  });
  assert.deepEqual(scoreboard([]), {
    runs: 0, wickets: 0, overs: '0.0', runRate: 0,
  });
});

test('ball labels, tones and aria text never rely on colour alone', () => {
  assert.equal(ballLabel(ball(1, 1, 1)), '•');
  assert.equal(ballLabel(ball(2, 1, 1, { runs: 4 })), '4');
  assert.equal(ballLabel(ball(3, 1, 1, { runs: 0, extras: 1, extraType: 'wide' })), 'wd');
  assert.equal(ballLabel(ball(4, 1, 1, { runs: 1, extraType: 'noball', extras: 1 })), 'nb');
  assert.equal(ballLabel(ball(5, 1, 1, { wicket: { playerOut: 'Aman', kind: 'lbw' } })), 'W');
  assert.equal(ballTone(ball(2, 1, 1, { runs: 4 })), 'four');
  assert.equal(ballTone(ball(3, 1, 1, { runs: 6 })), 'six');
  assert.equal(ballTone(ball(4, 1, 1, { runs: 4, extraType: 'noball', extras: 1 })), 'plain');
  assert.equal(ballTone(ball(5, 1, 1, { wicket: { playerOut: 'Aman', kind: 'lbw' } })), 'wicket');
  assert.match(ballAria(ball(5, 1, 1, { wicket: { playerOut: 'Aman', kind: 'lbw' } })), /Wicket, Aman out/);
  assert.equal(ballAria(ball(6, 1, 1, { runs: 1 })), '1 run');
});

test('batting card follows strike, wickets and the end of an over', () => {
  const squad = ['Aman', 'Ravi', 'Karan', 'Dev'];
  let card = buildBattingCard([], squad);
  assert.deepEqual(card.map((b) => [b.name, b.strike]), [['Aman', true], ['Ravi', false]]);

  // A single puts Ravi on strike with one run.
  card = buildBattingCard([ball(1, 1, 1, { batter: 'Aman', runs: 1 })], squad);
  assert.deepEqual(card.map((b) => [b.name, b.runs, b.balls, b.strike]), [
    ['Ravi', 0, 0, true], ['Aman', 1, 1, false],
  ]);

  // A wicket brings the next batter in; six legal balls later the ends swap.
  const over = [
    ball(1, 1, 1, { batter: 'Aman', runs: 1 }),
    ball(2, 1, 2, { batter: 'Ravi', runs: 0, wicket: { playerOut: 'Ravi', kind: 'bowled' } }),
    ball(3, 1, 3, { batter: 'Karan', runs: 0 }),
    ball(4, 1, 4, { batter: 'Karan', runs: 0 }),
    ball(5, 1, 5, { batter: 'Karan', runs: 0 }),
  ];
  card = buildBattingCard(over, squad);
  assert.deepEqual(card.map((b) => [b.name, b.strike]), [['Karan', true], ['Aman', false]]);
  card = buildBattingCard([...over, ball(6, 1, 6, { batter: 'Karan', runs: 0 })], squad);
  assert.deepEqual(card.map((b) => [b.name, b.strike]), [['Aman', true], ['Karan', false]]);
});

test('board model derives target, chase line, this over and a short summary', () => {
  const firstInnings = [
    ball(1, 1, 1, { innings: 1, runs: 6, commentary: 'Sameer to Aman, SIX.' }),
    ball(2, 1, 2, { innings: 1, runs: 4 }),
  ];
  const secondInnings = [
    ball(3, 1, 1, { innings: 2, batter: 'Rohit', runs: 1 }),
    ball(4, 1, 1, { innings: 2, batter: 'Rohit', runs: 0, extras: 1, extraType: 'wide' }),
    ball(5, 1, 2, { innings: 2, batter: 'Rohit', runs: 0, wicket: { playerOut: 'Rohit', kind: 'caught' } }),
  ];
  const model = buildBoardModel({
    balls: [...firstInnings, ...secondInnings],
    cycle: 0,
    meta: { cycle: 0, target: 11 },
    teams: ['Patna Pacers', 'Punjab Strikers'],
    squads: { 'Punjab Strikers': ['Rohit', 'Yuvan', 'Karan'] },
    newSeq: 5,
  });

  assert.equal(model.effectiveCycle, 0);
  assert.equal(model.innings, 2);
  assert.equal(model.battingTeam, 'Punjab Strikers');
  assert.equal(model.bowlingTeam, 'Patna Pacers');
  assert.equal(model.target, 11);
  assert.deepEqual(model.score, {
    runs: 2, wickets: 1, overs: '0.2', runRate: 6,
  });
  assert.match(model.chaseLine, /^Need 9 from 118 balls · Target 11$/);
  assert.deepEqual(model.thisOver.map((b) => [b.label, b.tone, b.aria, b.isNew]), [
    ['1', 'plain', '1 run', false],
    ['wd', 'plain', 'Wide, 1 extra', false],
    ['W', 'wicket', 'Wicket, Rohit out', true],
  ]);
  assert.match(model.summary, /^Sameer to Rohit, Wicket, Rohit out\. Punjab Strikers 2\/1 after 0\.2 overs\.$/);
  // A wicket brings in the next squad batter on strike; the non-striker stays.
  assert.deepEqual(
    model.batters.map((b) => [b.name, b.strike]),
    [['Karan', true], ['Yuvan', false]],
  );
});

test('board model still finds a target from ball data when meta is missing', () => {
  const balls = [
    ball(1, 1, 1, { runs: 3 }),
    ball(2, 1, 1, { innings: 2, runs: 1 }),
  ];
  const model = buildBoardModel({
    balls, cycle: 0, meta: null, teams: ['A', 'B'], squads: {}, newSeq: 2,
  });
  assert.equal(model.target, 4);
  assert.equal(model.battingTeam, 'B');
});

test('feed items are newest first with an over summary above its balls', () => {
  const balls = [];
  for (let i = 1; i <= 6; i += 1) {
    balls.push(ball(i, 1, i, { runs: i === 6 ? 1 : 0, commentary: `Ball ${i}` }));
  }
  balls.push(ball(7, 2, 1, { runs: 4, commentary: 'Ball 7' }));
  const items = buildFeedItems({ balls, cycle: 0, teams: ['Patna Pacers', 'Punjab Strikers'] });

  assert.equal(items[0].type, 'innings');
  assert.equal(items[0].text, '1st innings · Patna Pacers batting');
  // Over 2 is still in progress, so no "End of over 2" item yet.
  assert.deepEqual(items.slice(1, 3).map((i) => [i.type, i.type === 'ball' ? i.ball.seq : i.text]), [
    ['ball', 7], ['over', 'End of over 1: 1 run, 1/0'],
  ]);
  assert.equal(items.some((i) => i.type === 'over' && i.text.startsWith('End of over 2')), false);
  const seqs = items.filter((i) => i.type === 'ball').map((i) => i.ball.seq);
  assert.deepEqual(seqs, [7, 6, 5, 4, 3, 2, 1]);
});
