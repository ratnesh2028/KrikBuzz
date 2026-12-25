import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import { BUCKETS, bucketLabel } from '../lib/cricket.js';
import { InlineError } from './ui.jsx';

function newerOpen(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  for (const key of ['cycle', 'innings', 'over']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? a : b;
  }
  return a;
}

const openKeyOf = (open) => (open ? `${open.cycle}:${open.innings}:${open.over}` : '');

export default function PredictPanel({
  matchId, cycle, open, lastScored,
}) {
  const { user } = useAuth();
  const location = useLocation();
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(Boolean(user));
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(null);
  const [submitError, setSubmitError] = useState('');

  const propOpenKey = openKeyOf(open);
  const lastScoredKey = lastScored
    ? `${lastScored.cycle}:${lastScored.innings}:${lastScored.over}:${lastScored.total}`
    : '';

  useEffect(() => {
    if (!user) {
      setMe(null);
      setLoading(false);
      setLoadError(null);
      setSubmitError('');
      return undefined;
    }
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    (async () => {
      try {
        const data = await api(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`, {
          signal: controller.signal,
        });
        if (cancelled) return;
        setMe({
          predictions: Array.isArray(data.predictions) ? data.predictions : [],
          open: data.open ?? null,
        });
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setLoadError(err?.message || 'Could not load your picks.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [matchId, propOpenKey, lastScoredKey, user, reloadKey]);

  const effectiveOpen = useMemo(() => newerOpen(open, me?.open), [open, me?.open]);

  const openPick = useMemo(() => {
    if (!effectiveOpen || !me) return null;
    return me.predictions.find((p) => p.cycle === effectiveOpen.cycle
      && p.innings === effectiveOpen.innings
      && p.over === effectiveOpen.over) ?? null;
  }, [effectiveOpen, me]);

  const scored = useMemo(() => {
    if (!me) return [];
    return me.predictions
      .filter((p) => p.points != null && p.cycle === cycle)
      .sort((a, b) => (b.innings - a.innings) || (b.over - a.over));
  }, [me, cycle]);

  const latestResult = useMemo(() => {
    if (!lastScored) return null;
    const pick = scored.find((p) => p.cycle === lastScored.cycle
      && p.innings === lastScored.innings
      && p.over === lastScored.over);
    return pick ? { pick, total: lastScored.total } : null;
  }, [scored, lastScored]);

  const olderScored = scored.filter((p) => p !== latestResult?.pick).slice(0, 3);
  const ready = Boolean(user) && me !== null && !loading;
  const isNextMatch = Boolean(effectiveOpen) && effectiveOpen.cycle > cycle;
  const nextPath = `${location.pathname}${location.search}`;
  const loginTo = `/login?next=${encodeURIComponent(nextPath)}`;

  async function submit(bucket) {
    if (openPick || submitting || !ready || !effectiveOpen) return;
    setSubmitting(bucket);
    setSubmitError('');
    try {
      const data = await api(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
        method: 'POST',
        body: { innings: effectiveOpen.innings, over: effectiveOpen.over, bucket },
      });
      const saved = data.prediction;
      setMe((prev) => {
        const rows = (prev?.predictions ?? []).filter((p) => !(p.cycle === saved.cycle
          && p.innings === saved.innings && p.over === saved.over));
        return {
          predictions: [...rows, saved],
          open: prev?.open ?? effectiveOpen,
        };
      });
    } catch (err) {
      setSubmitError(err?.message || 'Your pick could not be saved. Please try again.');
      if (err?.status === 409) setReloadKey((key) => key + 1);
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <section className="panel overflow-hidden" aria-labelledby="predict-heading">
      <header className="border-b border-line px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {isNextMatch ? 'Next match' : 'Predict the over'}
          {effectiveOpen && (
            <span className="text-muted/70">
              {' '}· {effectiveOpen.innings === 2 ? '2nd innings' : '1st innings'}
            </span>
          )}
        </p>
        <h2 id="predict-heading" className="mt-0.5 font-score text-2xl font-bold leading-tight">
          {effectiveOpen ? `Over ${effectiveOpen.over}: how many runs?` : 'How many runs this over?'}
        </h2>
        <p className="mt-1 text-sm leading-snug text-muted">
          Total runs in the over, including extras. Locks at the first ball.
        </p>
      </header>

      <div className="px-4 py-4">
        {!user && (
          <>
            <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Runs in this over">
              {BUCKETS.map((bucket) => (
                <button
                  key={bucket}
                  type="button"
                  disabled
                  className="flex min-h-20 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-line bg-paper px-2 py-3 text-muted disabled:cursor-not-allowed"
                >
                  <span className="font-score text-3xl font-bold leading-none">{bucketLabel(bucket)}</span>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em]">runs</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex flex-col gap-3 rounded-lg bg-paper px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-snug text-muted">
                Log in to call the next over. Correct bucket scores 10 points, adjacent scores 3.
              </p>
              <Link to={loginTo} className="btn-primary btn-sm inline-flex shrink-0 items-center justify-center no-underline">
                Log in to predict
              </Link>
            </div>
          </>
        )}

        {user && me === null && loading && (
          <div aria-busy="true">
            <span className="sr-only">Checking your picks</span>
            <div className="grid grid-cols-3 gap-2.5" aria-hidden="true">
              {BUCKETS.map((bucket) => (
                <div key={bucket} className="skeleton h-20 rounded-xl" />
              ))}
            </div>
            <div className="skeleton mt-4 h-4 w-3/4" />
          </div>
        )}

        {user && me === null && !loading && loadError && (
          <div role="alert">
            <p className="error-box">{loadError}</p>
            <button
              type="button"
              className="btn-quiet btn-sm mt-3"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {user && me !== null && effectiveOpen && (
          <>
            <div
              className="grid grid-cols-3 gap-2.5"
              role="group"
              aria-label={`Runs in over ${effectiveOpen.over}`}
              aria-busy={submitting !== null}
            >
              {BUCKETS.map((bucket) => {
                const picked = openPick?.bucket === bucket;
                const lockedOut = Boolean(openPick) && !picked;
                // Keep the bucket being submitted enabled so focus is not lost
                // while the request is in flight; submit() ignores re-entry.
                const inFlight = submitting === bucket;
                const disabled = (!inFlight && submitting !== null) || loading || !ready || lockedOut;
                const style = picked
                  ? 'border-board bg-board text-white'
                  : disabled
                    ? 'border-line bg-paper text-muted opacity-70'
                    : 'border-line bg-white text-ink hover:border-board hover:bg-paper';
                return (
                  <button
                    key={bucket}
                    type="button"
                    aria-pressed={picked}
                    aria-label={`${bucketLabel(bucket).replace('–', ' to ').replace('+', ' or more')} runs`}
                    disabled={disabled}
                    onClick={() => submit(bucket)}
                    className={`flex min-h-20 flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-2 py-3 font-semibold transition-colors disabled:cursor-not-allowed ${style}`}
                  >
                    <span className="font-score text-3xl font-bold leading-none">{bucketLabel(bucket)}</span>
                    <span className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${picked ? 'text-white/70' : 'text-muted'}`}>
                      runs
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-3 min-h-10 text-sm leading-snug text-ink">
              {loading && (
                <span className="text-muted">Checking your pick for this over…</span>
              )}
              {!loading && openPick && (
                <>
                  <span className="font-semibold">
                    You picked {bucketLabel(openPick.bucket)}.
                  </span>
                  {' '}Locks when the over starts.
                </>
              )}
              {!loading && !openPick && (
                <span className="text-muted">
                  {submitting ? 'Saving your pick…' : 'One pick per over. Choose the bucket you expect.'}
                </span>
              )}
            </p>

            {submitError && (
              <div className="mt-1">
                <InlineError id="predict-error">{submitError}</InlineError>
              </div>
            )}

            {loadError && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-xs text-muted" role="alert">
                <span>Could not refresh your picks. {loadError}</span>
                <button
                  type="button"
                  className="min-h-11 shrink-0 font-semibold text-board underline underline-offset-2"
                  onClick={() => setReloadKey((key) => key + 1)}
                >
                  Retry
                </button>
              </div>
            )}
          </>
        )}

        {user && me !== null && !effectiveOpen && (
          <p className="error-box">The next open over is not available yet. Try again in a moment.</p>
        )}
      </div>

      {user && me !== null && (
        <div className="border-t border-line px-4 py-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Your scored picks
          </h3>

          {latestResult && (
            <p className="mt-2 rounded-lg bg-paper px-3 py-2.5 text-sm font-medium leading-snug text-ink">
              Over {latestResult.pick.over} had {latestResult.total} runs. You got{' '}
              {latestResult.pick.points} {latestResult.pick.points === 1 ? 'point' : 'points'}.
              <span className="mt-0.5 block text-xs font-normal text-muted">
                You picked {bucketLabel(latestResult.pick.bucket)}.
              </span>
            </p>
          )}

          {olderScored.length > 0 ? (
            <ul className="mt-2 divide-y divide-line text-sm">
              {olderScored.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 text-ink">
                    <span className="font-semibold">Over {p.over}</span>
                    <span className="text-muted"> · picked {bucketLabel(p.bucket)}</span>
                  </span>
                  <span className="shrink-0 font-score text-lg font-bold tabular-nums text-ink">
                    {p.points} {p.points === 1 ? 'pt' : 'pts'}
                  </span>
                </li>
              ))}
            </ul>
          ) : !latestResult && (
            <p className="mt-2 text-sm leading-snug text-muted">
              No scored picks yet. Results appear here once an over finishes.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
