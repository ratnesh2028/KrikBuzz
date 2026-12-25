import { isLegal, scoreboard, TEAMS } from '../lib/engine.js';
import { FALLBACK_ANSWER, INTENTS } from './askIntent.js';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const sumRuns = (balls) => balls.reduce((sum, b) => sum + b.runs + b.extras, 0);

function batStats(balls) {
  const stats = new Map();
  for (const b of balls) {
    if (!stats.has(b.batter)) stats.set(b.batter, { name: b.batter, runs: 0, balls: 0 });
    const row = stats.get(b.batter);
    row.runs += b.runs;
    if (b.extraType !== 'wide') row.balls += 1;
  }
  return stats;
}

function bowlStats(balls) {
  const stats = new Map();
  for (const b of balls) {
    if (!stats.has(b.bowler)) stats.set(b.bowler, { name: b.bowler, wickets: 0, conceded: 0 });
    const row = stats.get(b.bowler);
    row.conceded += b.runs + b.extras;
    if (b.wicket && b.wicket.kind !== 'run out') row.wickets += 1;
  }
  return stats;
}

function currentInningsOf(balls) {
  return Math.max(...balls.map((b) => b.innings));
}

function scoreAnswer(balls, inningsBalls, innings) {
  const team = TEAMS[innings - 1].name;
  const s = scoreboard(inningsBalls);
  if (innings === 1) {
    return `${team} are ${s.runs}/${s.wickets} after ${s.overs} overs in the first innings.`;
  }
  const first = balls.filter((b) => b.innings === 1);
  const target = sumRuns(first) + 1;
  if (s.runs >= target) {
    return `${team} have chased ${target}, reaching ${s.runs}/${s.wickets} after ${s.overs} overs.`;
  }
  if (s.wickets >= 10) {
    return `${team} were bowled out for ${s.runs} in ${s.overs} overs, chasing ${target}.`;
  }
  const legal = inningsBalls.filter(isLegal).length;
  if (legal >= 120) {
    return `${team} finished on ${s.runs}/${s.wickets} after ${s.overs} overs, ${target - s.runs} short of ${target}.`;
  }
  return `${team} are ${s.runs}/${s.wickets} after ${s.overs} overs, chasing ${target}. They need ${target - s.runs} more runs from ${120 - legal} balls.`;
}

export function answerFromData(intent, player, allBalls) {
  if (!INTENTS.includes(intent) || intent === 'unsupported') return FALLBACK_ANSWER;
  const balls = [...allBalls].sort((a, b) => a.seq - b.seq);
  if (!balls.length) return 'No balls have been bowled yet in this match.';

  const innings = currentInningsOf(balls);
  const cur = balls.filter((b) => b.innings === innings);
  const team = TEAMS[innings - 1].name;

  switch (intent) {
    case 'score':
      return scoreAnswer(balls, cur, innings);
    case 'run_rate': {
      const s = scoreboard(cur);
      return `The run rate for ${team} is ${s.runRate.toFixed(2)} after ${s.overs} overs.`;
    }
    case 'wickets': {
      const s = scoreboard(cur);
      return s.wickets === 0
        ? `${team} have not lost a wicket in ${s.overs} overs.`
        : `${team} have lost ${plural(s.wickets, 'wicket')} in ${s.overs} overs.`;
    }
    case 'top_scorer': {
      const rows = [...batStats(balls).values()].sort((a, b) => b.runs - a.runs
        || a.balls - b.balls || a.name.localeCompare(b.name));
      const top = rows[0];
      return `${top.name} is the top scorer with ${top.runs} runs from ${plural(top.balls, 'ball')}.`;
    }
    case 'top_wicket_taker': {
      const rows = [...bowlStats(balls).values()].sort((a, b) => b.wickets - a.wickets
        || a.conceded - b.conceded || a.name.localeCompare(b.name));
      const top = rows[0];
      if (!top || top.wickets === 0) return 'No bowler has taken a wicket yet.';
      return `${top.name} has taken the most wickets: ${plural(top.wickets, 'wicket')} for ${plural(top.conceded, 'run')}.`;
    }
    case 'player_runs': {
      const row = batStats(balls).get(player);
      if (!row || row.balls === 0) return `${player} has not faced a ball yet.`;
      return `${player} has ${row.runs} runs from ${plural(row.balls, 'ball')}.`;
    }
    case 'player_wickets': {
      const row = bowlStats(balls).get(player);
      if (!row) return `${player} has not bowled yet.`;
      return `${player} has taken ${plural(row.wickets, 'wicket')} and conceded ${plural(row.conceded, 'run')}.`;
    }
    case 'fours':
    case 'sixes': {
      const value = intent === 'fours' ? 4 : 6;
      const word = intent === 'fours' ? 'four' : 'six';
      const pluralWord = intent === 'fours' ? 'fours' : 'sixes';
      const count = balls.filter((b) => b.runs === value && !b.extraType).length;
      if (count === 0) return `No ${pluralWord} have been hit yet in this match.`;
      return count === 1
        ? `There has been 1 ${word} in this match.`
        : `There have been ${count} ${pluralWord} in this match.`;
    }
    case 'last_over': {
      const over = Math.max(...cur.map((b) => b.over));
      const inOver = cur.filter((b) => b.over === over);
      const runs = sumRuns(inOver);
      const complete = inOver.filter(isLegal).length >= 6;
      return complete
        ? `Over ${over} finished with ${runs} runs.`
        : `Over ${over} has ${runs} runs so far.`;
    }
    case 'last_wicket': {
      let index = -1;
      for (let i = balls.length - 1; i >= 0; i -= 1) {
        if (balls[i].wicket) { index = i; break; }
      }
      if (index < 0) return 'No wickets have fallen yet.';
      const b = balls[index];
      const out = b.wicket.playerOut || b.batter;
      const before = balls.slice(0, index + 1).filter((x) => x.batter === out);
      const runs = before.reduce((sum, x) => sum + x.runs, 0);
      const faced = before.filter((x) => x.extraType !== 'wide').length;
      const how = b.wicket.kind === 'bowled' ? 'bowled by' : b.wicket.kind === 'caught' ? 'caught off' : 'out to';
      return `${out} was ${how} ${b.bowler} for ${runs} runs from ${plural(faced, 'ball')} in over ${b.over}.${b.ball}.`;
    }
    default:
      return FALLBACK_ANSWER;
  }
}
