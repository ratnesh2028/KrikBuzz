export const TEAM_NAMES = ['Patna Pacers', 'Punjab Strikers'];
export const BUCKETS = ['0-5', '6-10', '11+'];
export const BUCKET_LABELS = { '0-5': '0–5', '6-10': '6–10', '11+': '11+' };
export const bucketLabel = (bucket) => BUCKET_LABELS[bucket] ?? bucket;

export const isLegal = (b) => b.extraType !== 'wide' && b.extraType !== 'noball';

export function scoreboard(balls) {
  let runs = 0;
  let wickets = 0;
  let legal = 0;
  for (const b of balls) {
    runs += b.runs + b.extras;
    if (b.wicket) wickets += 1;
    if (isLegal(b)) legal += 1;
  }
  return {
    runs,
    wickets,
    overs: `${Math.floor(legal / 6)}.${legal % 6}`,
    runRate: legal ? (runs * 6) / legal : 0,
  };
}

export function ballTone(ball) {
  if (ball.wicket) return 'wicket';
  if (!ball.extraType && ball.runs === 4) return 'four';
  if (!ball.extraType && ball.runs === 6) return 'six';
  return 'plain';
}

export function ballLabel(ball) {
  if (ball.wicket) return 'W';
  if (ball.extraType === 'wide') return 'wd';
  if (ball.extraType === 'noball') return 'nb';
  if (ball.runs === 0) return '•';
  return String(ball.runs);
}

export function ballAria(ball) {
  if (ball.wicket) return `Wicket, ${ball.wicket.playerOut} out`;
  if (ball.extraType === 'wide') return `Wide, ${ball.extras} extra`;
  if (ball.extraType === 'noball') return `No ball, ${ball.extras} extra`;
  if (ball.runs === 0) return 'Dot ball';
  return `${ball.runs} run${ball.runs === 1 ? '' : 's'}`;
}

// Replays the current innings from its deliveries to find who is on strike,
// including a new batter who has not faced a ball yet. Nothing is hand-typed.
export function buildBattingCard(inningsBalls, players = []) {
  const stats = new Map();
  const ensure = (name) => {
    if (!name) return null;
    if (!stats.has(name)) stats.set(name, { name, runs: 0, balls: 0 });
    return stats.get(name);
  };
  const squad = players.length ? players : null;
  let striker = squad?.[0] ?? inningsBalls[0]?.batter ?? null;
  let other = squad?.[1] ?? inningsBalls.find((b) => b.batter !== striker)?.batter ?? null;
  let next = 2;
  ensure(striker);
  ensure(other);

  let prev = null;
  for (const b of inningsBalls) {
    if (prev && (b.over !== prev.over || b.innings !== prev.innings)) {
      [striker, other] = [other, striker];
    }
    ensure(b.batter);
    if (b.batter !== striker) {
      if (b.batter === other) [striker, other] = [other, striker];
      else striker = b.batter;
    }
    const row = ensure(b.batter);
    row.runs += b.runs;
    if (b.extraType !== 'wide') row.balls += 1;

    if (b.wicket) {
      striker = squad ? (next < squad.length ? squad[next] : null) : null;
      next += 1;
      if (striker) ensure(striker);
    } else if (b.runs % 2 === 1) {
      [striker, other] = [other, striker];
    }
    prev = b;
  }

  // If the latest ball finished a six-ball over, the ends have already changed
  // for the next delivery even though that delivery has not arrived yet.
  if (prev) {
    const overBalls = inningsBalls.filter((b) => b.over === prev.over && b.innings === prev.innings);
    if (overBalls.filter(isLegal).length >= 6) [striker, other] = [other, striker];
  }

  const rows = [];
  if (striker) rows.push({ ...ensure(striker), strike: true });
  if (other && other !== striker) rows.push({ ...ensure(other), strike: false });
  if (!rows.length) {
    const first = ensure(squad?.[0] ?? 'Opener');
    const second = ensure(squad?.[1] ?? 'Partner');
    rows.push({ ...first, strike: true }, { ...second, strike: false });
  }
  return rows;
}

export function buildBoardModel({
  balls, cycle, meta, teams, squads, newSeq,
}) {
  const teamNames = teams?.length === 2 ? teams : TEAM_NAMES;
  let latestCycle = cycle ?? 0;
  for (const b of balls) if ((b.cycle ?? 0) > latestCycle) latestCycle = b.cycle;
  const effectiveCycle = latestCycle;
  const cycleBalls = balls
    .filter((b) => b.cycle === effectiveCycle)
    .sort((a, b) => a.seq - b.seq);
  const innings = cycleBalls.length ? Math.max(...cycleBalls.map((b) => b.innings)) : 1;
  const inningsBalls = cycleBalls.filter((b) => b.innings === innings);
  const score = scoreboard(inningsBalls);
  const legal = inningsBalls.filter(isLegal).length;
  const battingTeam = teamNames[innings - 1] ?? TEAM_NAMES[innings - 1];
  const bowlingTeam = teamNames[2 - innings] ?? TEAM_NAMES[2 - innings];

  const firstBalls = cycleBalls.filter((b) => b.innings === 1);
  const firstScore = scoreboard(firstBalls);
  let target = null;
  if (innings === 2) {
    if (meta?.cycle === effectiveCycle && Number.isFinite(meta.target)) target = meta.target;
    else if (firstBalls.length) target = firstScore.runs + 1;
  }

  const lastBall = inningsBalls.at(-1) ?? null;
  const thisOver = lastBall
    ? inningsBalls
      .filter((b) => b.over === lastBall.over)
      .map((b) => ({
        ...b, label: ballLabel(b), tone: ballTone(b), aria: ballAria(b), isNew: b.seq === newSeq,
      }))
    : [];
  const batters = buildBattingCard(inningsBalls, squads?.[battingTeam] ?? []);

  let bowler = { name: 'Yet to bowl', wickets: 0, runs: 0 };
  if (lastBall) {
    const mine = inningsBalls.filter((b) => b.bowler === lastBall.bowler);
    bowler = {
      name: lastBall.bowler,
      wickets: mine.filter((b) => b.wicket && b.wicket.kind !== 'run out').length,
      runs: mine.reduce((sum, b) => sum + b.runs + b.extras, 0),
    };
  }

  let chaseLine = 'First innings in progress';
  if (innings === 2 && target != null) {
    const need = target - score.runs;
    const left = 120 - legal;
    if (need <= 0) chaseLine = `${battingTeam} have chased ${target}`;
    else if (score.wickets >= 10) chaseLine = `${battingTeam} bowled out for ${score.runs}`;
    else if (left <= 0) chaseLine = `${battingTeam} finished ${need} short of ${target}`;
    else chaseLine = `Need ${need} from ${left} balls · Target ${target}`;
  } else if (innings === 2) {
    chaseLine = 'Second innings in progress';
  }

  let summary = `${battingTeam} are waiting for the first ball.`;
  if (lastBall) {
    const desc = lastBall.wicket
      ? `Wicket, ${lastBall.wicket.playerOut} out`
      : lastBall.extraType === 'wide' ? 'Wide'
        : lastBall.extraType === 'noball' ? 'No ball'
          : lastBall.runs === 0 ? 'Dot ball'
            : lastBall.runs === 4 ? 'Four'
              : lastBall.runs === 6 ? 'Six'
                : `${lastBall.runs} run${lastBall.runs === 1 ? '' : 's'}`;
    summary = `${lastBall.bowler} to ${lastBall.batter}, ${desc}. ${battingTeam} ${score.runs}/${score.wickets} after ${score.overs} overs.`;
  }

  return {
    effectiveCycle,
    innings,
    cycleBalls,
    inningsBalls,
    score,
    legalBalls: legal,
    battingTeam,
    bowlingTeam,
    target,
    lastBall,
    thisOver,
    batters,
    bowler,
    chaseLine,
    summary,
    teams: teamNames,
  };
}

// Newest-first list: an innings header, then over summaries above their balls.
export function buildFeedItems({
  balls, cycle, teams,
}) {
  const teamNames = teams?.length === 2 ? teams : TEAM_NAMES;
  const cycleBalls = balls.filter((b) => b.cycle === cycle).sort((a, b) => a.seq - b.seq);
  const inningsNumbers = [...new Set(cycleBalls.map((b) => b.innings))].sort((a, b) => b - a);
  const items = [];
  for (const inn of inningsNumbers) {
    const ib = cycleBalls.filter((b) => b.innings === inn);
    items.push({
      type: 'innings',
      key: `innings-${cycle}-${inn}`,
      text: `${inn === 2 ? '2nd innings' : '1st innings'} · ${teamNames[inn - 1]} batting`,
    });
    const overs = [...new Set(ib.map((b) => b.over))].sort((a, b) => b - a);
    const maxOver = Math.max(...overs);
    const totalWickets = scoreboard(ib).wickets;
    const hasLaterInnings = cycleBalls.some((b) => b.innings > inn);
    for (const over of overs) {
      const ob = ib.filter((b) => b.over === over).sort((a, b) => a.seq - b.seq);
      const legal = ob.filter(isLegal).length;
      const complete = legal >= 6 || over < maxOver || hasLaterInnings || totalWickets >= 10;
      if (complete) {
        const s = scoreboard(ib.filter((b) => b.over <= over));
        const runs = ob.reduce((sum, b) => sum + b.runs + b.extras, 0);
        items.push({
          type: 'over',
          key: `over-${cycle}-${inn}-${over}`,
          text: `End of over ${over}: ${runs} ${runs === 1 ? 'run' : 'runs'}, ${s.runs}/${s.wickets}`,
        });
      }
      for (let i = ob.length - 1; i >= 0; i -= 1) {
        const b = ob[i];
        items.push({
          type: 'ball', key: `ball-${b.seq}`, ball: b, label: ballLabel(b), tone: ballTone(b), aria: ballAria(b),
        });
      }
    }
  }
  return items;
}

export function overTotal(balls, cycle, innings, over) {
  const ob = balls.filter((b) => b.cycle === cycle && b.innings === innings && b.over === over);
  if (!ob.length) return null;
  return ob.reduce((sum, b) => sum + b.runs + b.extras, 0);
}
