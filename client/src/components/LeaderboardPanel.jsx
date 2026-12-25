import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { EmptyState, SkeletonRows } from './ui.jsx';

function withRanks(rows) {
  return rows.map((row, index) => ({ ...row, rank: row.rank ?? index + 1 }));
}

export default function LeaderboardPanel({
  matchId, cycle, user, boardEvent,
}) {
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  // A new match means a new table: clear the old one and load this cycle.
  useEffect(() => {
    setRows(null);
    setLoading(true);
    setError(null);
  }, [cycle]);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const data = await api(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`, {
          signal: controller.signal,
        });
        if (cancelled) return;
        setRows(withRanks(Array.isArray(data.leaderboard) ? data.leaderboard : []));
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setError(err?.message || 'Could not load the leaderboard.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [matchId, cycle, reloadKey]);

  // The simulator pushes a freshly scored table as soon as an over finishes.
  useEffect(() => {
    if (!boardEvent || boardEvent.cycle !== cycle || !Array.isArray(boardEvent.leaderboard)) return;
    setRows(withRanks(boardEvent.leaderboard));
    setLoading(false);
    setError(null);
  }, [boardEvent, cycle]);

  const retry = () => {
    setLoading(true);
    setReloadKey((key) => key + 1);
  };

  return (
    <section className="panel overflow-hidden" aria-labelledby="leaderboard-heading">
      <header className="border-b border-line px-4 py-3">
        <h2 id="leaderboard-heading" className="font-score text-xl font-bold uppercase tracking-wide">
          Leaderboard
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          Points from this match only. Every new match starts at zero.
        </p>
      </header>

      {loading && rows === null && (
        <>
          <span className="sr-only">Loading the leaderboard</span>
          <SkeletonRows rows={4} />
        </>
      )}

      {error && rows === null && (
        <div className="empty-state" role="alert">
          <p className="font-score text-xl font-bold">Table unavailable</p>
          <p className="max-w-sm text-sm text-muted">{error}</p>
          <button type="button" className="btn-primary mt-2" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {rows !== null && rows.length === 0 && !error && (
        <EmptyState title="No points yet">
          Correct over predictions appear here as soon as each over is complete.
        </EmptyState>
      )}

      {rows !== null && rows.length > 0 && (
        <>
          {error && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-wicket/5 px-4 py-2 text-xs font-medium text-wicket" role="alert">
              <span>Could not refresh the table. Showing the last update.</span>
              <button type="button" className="min-h-11 font-semibold underline underline-offset-2" onClick={retry}>
                Retry
              </button>
            </div>
          )}
          <table className="w-full table-fixed border-collapse text-left">
            <caption className="sr-only">Fan leaderboard for this match</caption>
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-[0.12em] text-muted">
                <th scope="col" className="w-14 px-4 py-2 font-semibold">Rank</th>
                <th scope="col" className="px-1 py-2 font-semibold">Fan</th>
                <th scope="col" className="w-16 px-4 py-2 text-right font-semibold">Pts</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isMe = Boolean(user?.id) && row.userId === user.id;
                return (
                  <tr
                    key={row.userId}
                    className={`border-b border-line last:border-b-0 ${isMe ? 'bg-live/15' : ''}`}
                  >
                    <td className="px-4 py-3 align-middle font-score text-xl font-bold tabular-nums text-ink">
                      {row.rank}
                    </td>
                    <td className="px-1 py-3 align-middle text-[15px] font-medium text-ink">
                      <span className="break-words">
                        {row.name}
                        {isMe && (
                          <span className="ml-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                            You
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right align-middle font-score text-2xl font-bold tabular-nums text-ink">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
