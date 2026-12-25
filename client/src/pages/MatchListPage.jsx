import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import { EmptyState, ErrorPanel } from '../components/ui.jsx';
import { api } from '../api/client.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { TEAM_NAMES } from '../lib/cricket.js';

function scoreFor(match, inningsNumber) {
  const s = inningsNumber === 1 ? match?.score?.innings1 : match?.score?.innings2;
  return {
    runs: Number.isFinite(s?.runs) ? s.runs : 0,
    wickets: Number.isFinite(s?.wickets) ? s.wickets : 0,
    overs: typeof s?.overs === 'string' ? s.overs : '0.0',
    runRate: Number.isFinite(s?.runRate) ? s.runRate : 0,
  };
}

function MatchCard({ match }) {
  const teams = Array.isArray(match.teams) && match.teams.length === 2 ? match.teams : TEAM_NAMES;
  const innings = match.innings === 2 ? 2 : 1;
  const current = scoreFor(match, innings);

  return (
    <article className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3 sm:px-6">
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink">
          <span className="size-2 rounded-full bg-live" aria-hidden="true" />
          Live right now
        </span>
        <span className="text-xs font-medium uppercase tracking-[0.1em] text-muted">
          T20 · Demo match
        </span>
      </div>

      <div className="grid gap-6 px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:px-6 sm:py-6">
        <div className="min-w-0">
          <div className="space-y-4">
            {teams.map((team, index) => {
              const inningsNumber = index + 1;
              const s = scoreFor(match, inningsNumber);
              const batting = innings === inningsNumber;
              const hasBatted = batting || s.overs !== '0.0' || s.runs > 0 || s.wickets > 0;
              return (
                <div key={team} className="flex items-end justify-between gap-4">
                  <div className="min-w-0">
                    <p className={`font-score text-2xl font-bold uppercase leading-tight tracking-wide sm:text-3xl ${batting ? 'text-ink' : 'text-muted'}`}>
                      {team}
                    </p>
                    <p className="mt-0.5 text-xs font-medium uppercase tracking-[0.1em] text-muted">
                      {batting
                        ? `${inningsNumber === 2 ? '2nd' : '1st'} innings · batting`
                        : hasBatted ? 'Innings complete' : 'Yet to bat'}
                    </p>
                  </div>
                  {hasBatted && (
                    <div className="shrink-0 text-right">
                      <p className="font-score text-4xl font-bold leading-none tabular-nums text-ink sm:text-5xl">
                        {s.runs}
                        <span className="text-muted">/{s.wickets}</span>
                      </p>
                      <p className="mt-1 text-xs font-medium tabular-nums text-muted">
                        {s.overs} overs
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-4 text-sm leading-snug text-muted">
            {innings === 2 && Number.isFinite(match.target) && (
              <>
                <span className="font-semibold text-ink">Chasing {match.target}</span>
                {' · '}
              </>
            )}
            {current.runs}/{current.wickets} after {current.overs} overs
            {' · '}Run rate {current.runRate.toFixed(2)}
          </p>
        </div>

        <Link
          to={`/match/${encodeURIComponent(match.id)}`}
          className="btn-primary inline-flex w-full items-center justify-center gap-2 no-underline sm:w-auto"
        >
          Watch live
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function ListSkeleton() {
  return (
    <div className="panel p-5 sm:p-6" aria-busy="true">
      <span className="sr-only">Loading the live match</span>
      <div aria-hidden="true">
        <div className="flex items-center justify-between gap-3">
          <div className="skeleton h-4 w-28" />
          <div className="skeleton h-4 w-24" />
        </div>
        <div className="mt-6 space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div className="skeleton h-8 w-40" />
            <div className="skeleton h-10 w-24" />
          </div>
          <div className="flex items-end justify-between gap-4">
            <div className="skeleton h-8 w-44" />
            <div className="skeleton h-4 w-20" />
          </div>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="skeleton h-4 w-56" />
          <div className="skeleton h-11 w-full sm:w-32" />
        </div>
      </div>
    </div>
  );
}

export default function MatchListPage() {
  const [matches, setMatches] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  usePageTitle('Krikbuzz Live — Live cricket match centre');

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const controller = new AbortController();

    async function load() {
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await api('/api/matches', { signal: controller.signal });
        if (cancelled) return;
        setMatches(Array.isArray(data.matches) ? data.matches : []);
        setError(null);
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(err?.message || 'Could not load the matches.');
      } finally {
        inFlight = false;
        if (!cancelled) setLoading(false);
      }
    }

    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) load();
    }, 4000);
    const onOnline = () => load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reloadKey]);

  const retry = () => {
    if (matches === null) setLoading(true);
    setError(null);
    setReloadKey((key) => key + 1);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
              Match centre
            </p>
            <h1 className="mt-1 font-score text-4xl font-bold leading-none sm:text-5xl">
              Live cricket, ball by ball
            </h1>
          </div>
          <p className="text-sm text-muted">One ball every 2.5 seconds</p>
        </div>

        <div className="mt-6">
          {loading && matches === null && <ListSkeleton />}

          {!loading && error && matches === null && (
            <ErrorPanel
              title="Live scores are taking a breather"
              message={error}
              onRetry={retry}
              retryLabel="Try again"
            />
          )}

          {matches !== null && error && (
            <div
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-wicket/25 bg-wicket/5 px-3 py-2 text-sm font-medium text-wicket"
              role="alert"
            >
              <span>Could not refresh the live score. Showing the last update.</span>
              <button type="button" className="min-h-11 font-semibold underline underline-offset-2" onClick={retry}>
                Retry
              </button>
            </div>
          )}

          {matches !== null && matches.length === 0 && !error && (
            <section className="panel">
              <EmptyState title="No live match right now">
                <p>A new simulated match starts automatically. Check again in a moment.</p>
                <button type="button" className="btn-quiet btn-sm mt-2" onClick={retry}>
                  Check again
                </button>
              </EmptyState>
            </section>
          )}

          {matches !== null && matches.map((match) => (
            <MatchCard key={match.id} match={match} />
          ))}
        </div>
      </main>
      <footer className="mx-auto w-full max-w-5xl px-4 pb-6 pt-2 text-xs leading-relaxed text-muted">
        Krikbuzz Live · A simulated T20 for demonstration. Every score is computed from stored ball data.
      </footer>
    </div>
  );
}
