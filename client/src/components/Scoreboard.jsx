import { useEffect, useRef, useState } from 'react';
import { StatusPill } from './ui.jsx';

const TONE_CLASS = {
  plain: '',
  four: 'chip-four',
  six: 'chip-six',
  wicket: 'chip-wicket',
};

const WICKET_KIND = {
  bowled: 'bowled',
  caught: 'caught',
  lbw: 'lbw',
  'run out': 'run out',
  stumped: 'stumped',
  'caught and bowled': 'caught and bowled',
};

function wicketText(ball) {
  const who = ball.wicket?.playerOut || ball.batter;
  const kind = WICKET_KIND[ball.wicket?.kind] || ball.wicket?.kind || 'out';
  return `${who} out, ${kind}`;
}

export function BoardSkeleton() {
  return (
    <header className="board" aria-label="Loading live scoreboard" aria-busy="true">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          <div className="skeleton-dark h-5 w-52 rounded-md" />
          <div className="skeleton-dark h-6 w-16 rounded-full" />
        </div>
        <div className="mt-3 flex items-end justify-between gap-4">
          <div>
            <div className="skeleton-dark h-3 w-36 rounded-md" />
            <div className="skeleton-dark mt-2 h-12 w-32 rounded-lg" />
          </div>
          <div className="skeleton-dark h-8 w-20 rounded-lg" />
        </div>
        <div className="skeleton-dark mt-3 h-4 w-48 rounded-md" />
        <div className="mt-3 flex items-center gap-2">
          <div className="skeleton-dark h-3 w-14 rounded-md" />
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton-dark size-9 rounded-full" />)}
        </div>
      </div>
    </header>
  );
}

export default function Scoreboard({
  model, status, newSeq, compact = false,
}) {
  const [banner, setBanner] = useState(null);
  const [flash, setFlash] = useState(false);
  const stripRef = useRef(null);
  const lastBall = model?.lastBall ?? null;
  const lastBallSeq = lastBall?.seq ?? 0;
  const lastBallWicket = lastBall?.wicket
    ? `${lastBall.wicket.playerOut ?? ''}:${lastBall.wicket.kind ?? ''}`
    : '';

  // A new wicket flashes the board once and names the batter for a moment.
  // Depend on primitives so a late commentary update for the same ball does
  // not re-trigger the flash.
  useEffect(() => {
    if (!newSeq || !lastBall || lastBallSeq !== newSeq || !lastBall.wicket) return undefined;
    setBanner({ seq: lastBall.seq, text: wicketText(lastBall) });
    setFlash(true);
    const flashTimer = window.setTimeout(() => setFlash(false), 1000);
    const bannerTimer = window.setTimeout(() => {
      setBanner((current) => (current?.seq === lastBallSeq ? null : current));
    }, 4000);
    return () => {
      window.clearTimeout(flashTimer);
      window.clearTimeout(bannerTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newSeq, lastBallSeq, lastBallWicket]);

  // A new match starts clean: never carry the previous match's wicket flash
  // or banner into the fresh scoreboard.
  const cycleNow = model?.effectiveCycle;
  useEffect(() => {
    setBanner(null);
    setFlash(false);
  }, [cycleNow]);

  const thisOver = model?.thisOver ?? [];
  const lastChipSeq = thisOver.at(-1)?.seq ?? 0;
  useEffect(() => {
    const el = stripRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [lastChipSeq]);

  if (!model) return <BoardSkeleton />;

  const {
    teams, battingTeam, score, chaseLine, innings, batters, bowler,
  } = model;

  return (
    <header className={`board ${flash ? 'board-flash' : ''}`} aria-label="Live scoreboard">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between gap-3">
          {banner ? (
            <p
              key={banner.seq}
              aria-hidden="true"
              className="wicket-banner flex h-8 min-w-0 items-center gap-2 rounded-lg bg-wicket px-3 text-sm font-semibold text-white"
            >
              <span className="shrink-0 font-score text-base font-bold uppercase tracking-wide">Wicket</span>
              <span className="shrink-0 text-white/60" aria-hidden="true">·</span>
              <span className="truncate">{banner.text}</span>
            </p>
          ) : (
            <p className="min-w-0 truncate font-score text-lg font-semibold uppercase leading-tight tracking-wide text-white sm:text-xl">
              {teams[0]}
              <span className="px-1.5 text-white/60">v</span>
              {teams[1]}
            </p>
          )}
          <StatusPill status={status} />
        </div>

        <div className="mt-0.5 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase leading-tight tracking-[0.14em] text-white/65">
              {battingTeam}
              <span className="px-1 text-white/40" aria-hidden="true">·</span>
              {innings === 2 ? '2nd innings' : '1st innings'}
            </p>
            <p className="score mt-1.5">
              {score.runs}
              <span className="text-white/60">/{score.wickets}</span>
            </p>
          </div>
          <div className="shrink-0 pb-1 text-right">
            <p className="font-score text-3xl font-semibold leading-none tabular-nums text-white">
              {score.overs}
              <span className="pl-1 font-sans text-[11px] font-medium uppercase tracking-[0.12em] text-white/60">ov</span>
            </p>
            <p className="mt-1.5 text-sm text-white/75">
              Run rate <span className="tabular-nums text-white">{score.runRate.toFixed(2)}</span>
            </p>
          </div>
        </div>

        <p className="mt-1.5 text-sm font-medium leading-snug text-white/85">{chaseLine}</p>

        {!compact && (
          <div className="mt-1.5 space-y-0.5 text-sm leading-tight text-white/80">
            <p className="flex flex-wrap gap-x-4 gap-y-0.5">
              {batters.map((b) => (
                <span key={b.name} className="whitespace-nowrap">
                  <span className="font-semibold text-white">
                    {b.name}
                    {b.strike && <span aria-hidden="true">*</span>}
                    {b.strike && <span className="sr-only"> (on strike)</span>}
                  </span>
                  {' '}
                  <span className="tabular-nums">{b.runs} ({b.balls})</span>
                </span>
              ))}
            </p>
            <p className="flex flex-wrap gap-x-2">
              <span className="text-white/60">Bowler</span>
              <span className="font-semibold text-white">{bowler.name}</span>
              <span className="tabular-nums">{bowler.wickets}/{bowler.runs}</span>
            </p>
          </div>
        )}

        <div className="mt-2 flex items-center gap-2.5">
          <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/60">
            This over
          </span>
          {thisOver.length > 0 ? (
            <div
              ref={stripRef}
              role="list"
              aria-label="This over, oldest ball first"
              className={`over-strip flex min-w-0 flex-1 items-center overflow-x-auto py-0.5 ${thisOver.length > 6 ? 'chips-dense gap-1' : 'gap-1.5'}`}
            >
              {thisOver.map((b) => (
                <span
                  key={b.seq}
                  role="listitem"
                  aria-label={b.aria}
                  title={b.aria}
                  className={`chip ${TONE_CLASS[b.tone] ?? ''} ${b.isNew ? 'chip-new' : ''} ${b.label.length > 1 ? 'text-xs uppercase' : 'text-base'}`}
                >
                  {b.label}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-sm text-white/65">Waiting for the first ball</span>
          )}
        </div>
      </div>
    </header>
  );
}
