// Pure cricket logic: no database, no network. Easy to test.
export const BUCKETS = ['0-5', '6-10', '11+'];
export const bucketOf = (runs) => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
export const points = (pick, runs) => {
  const gap = Math.abs(BUCKETS.indexOf(pick) - BUCKETS.indexOf(bucketOf(runs)));
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
};
export const isLegal = (b) => b.extraType !== 'wide' && b.extraType !== 'noball';

// balls = one innings. b.runs = off the bat, b.extras = extra runs.
export function scoreboard(balls) {
  let runs = 0, wickets = 0, legal = 0;
  for (const b of balls) {
    runs += b.runs + b.extras;
    if (b.wicket) wickets++;
    if (isLegal(b)) legal++;
  }
  return {
    runs, wickets,
    overs: `${Math.floor(legal / 6)}.${legal % 6}`,
    runRate: legal ? Number(((runs * 6) / legal).toFixed(2)) : 0,
  };
}

export function createLimiter(max, windowMs, now = Date.now) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
    const ok = recent.length < max;
    if (ok) recent.push(t);
    hits.set(key, recent);
    return ok;
  };
}

// Small seeded random generator: same seed, same match.
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const TEAMS = [
  { name: 'Patna Pacers', players: ['Aman','Ravi','Kunal','Imran','Deepak','Sahil','Nitin','Arjun','Vikas','Farhan','Manish'] },
  { name: 'Punjab Strikers', players: ['Gurpreet','Harsh','Yuvan','Karan','Rohit','Jatin','Sameer','Aditya','Mohit','Zaid','Ankit'] },
];

// Returns every delivery of a 2-innings T20. over and ball are 1-based.
// ball = number of the legal ball being attempted, so a wide repeats it.
export function generateMatch(seed, overs = 20) {
  const rand = rng(seed + 1);
  const deliveries = [];
  let target = Infinity;
  for (let innings = 1; innings <= 2; innings++) {
    const bat = TEAMS[innings - 1].players;
    const bowlers = TEAMS[2 - innings].players.slice(6);
    let striker = 0, other = 1, next = 2, wickets = 0, total = 0;
    for (let over = 1; over <= overs && wickets < 10 && total < target; over++) {
      let legal = 0;
      while (legal < 6 && wickets < 10 && total < target) {
        const r = rand();
        const d = { innings, over, ball: legal + 1, batter: bat[striker],
          bowler: bowlers[(over - 1) % bowlers.length], runs: 0, extras: 0, extraType: null, wicket: null };
        if (r < 0.04) { d.extraType = 'wide'; d.extras = 1; }
        else if (r < 0.05) { d.extraType = 'noball'; d.extras = 1; }
        else if (r < 0.10) { d.wicket = { playerOut: bat[striker], kind: rand() < 0.5 ? 'bowled' : 'caught' }; }
        else { d.runs = r < 0.45 ? 0 : r < 0.75 ? 1 : r < 0.83 ? 2 : r < 0.85 ? 3 : r < 0.94 ? 4 : 6; }
        deliveries.push(d);
        total += d.runs + d.extras;
        if (isLegal(d)) legal++;
        if (d.wicket) { wickets++; striker = next++; }
        else if (d.runs % 2) [striker, other] = [other, striker];
      }
      [striker, other] = [other, striker];
    }
    if (innings === 1) target = total + 1;
  }
  return deliveries;
}
