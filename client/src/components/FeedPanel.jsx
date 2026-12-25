import { buildFeedItems } from '../lib/cricket.js';
import { EmptyState } from './ui.jsx';

const TONE_CLASS = {
  plain: '',
  four: 'chip-four',
  six: 'chip-six',
  wicket: 'chip-wicket',
};

export default function FeedPanel({
  model, newSeq, className = '',
}) {
  const items = model
    ? buildFeedItems({
      balls: model.cycleBalls,
      cycle: model.effectiveCycle,
      teams: model.teams,
    })
    : [];

  return (
    <section className={`panel overflow-hidden ${className}`} aria-labelledby="feed-heading">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="feed-heading" className="font-score text-xl font-bold uppercase tracking-wide">
          Ball-by-ball
        </h2>
        <span className="text-xs font-medium uppercase tracking-[0.1em] text-muted">
          Newest first
        </span>
      </header>

      {items.length === 0 ? (
        <EmptyState title="No deliveries yet">
          Every ball will appear here the moment it is bowled, with the live call.
        </EmptyState>
      ) : (
        <ol aria-label="Ball-by-ball commentary, newest first">
          {items.map((item) => {
            if (item.type === 'innings') {
              return (
                <li
                  key={item.key}
                  className="border-y border-line bg-board px-4 py-2 font-score text-lg font-semibold uppercase tracking-wide text-white first:border-t-0"
                >
                  {item.text}
                </li>
              );
            }
            if (item.type === 'over') {
              return (
                <li
                  key={item.key}
                  className="border-y border-line bg-paper px-4 py-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted"
                >
                  {item.text}
                </li>
              );
            }
            const b = item.ball;
            return (
              <li
                key={item.key}
                data-seq={b.seq}
                className={`flex items-start gap-2.5 border-b border-line px-4 py-3 last:border-b-0 ${b.seq === newSeq ? 'bg-live/10' : ''}`}
              >
                <span className="w-9 shrink-0 pt-1.5 font-score text-base font-semibold leading-none tabular-nums text-ink">
                  {b.over}.{b.ball}
                </span>
                <span
                  aria-hidden="true"
                  title={item.aria}
                  className={`chip mt-0.5 ${TONE_CLASS[item.tone] ?? ''} ${item.label.length > 1 ? 'text-xs uppercase' : 'text-base'}`}
                >
                  {item.label}
                </span>
                <p className="min-w-0 flex-1 pt-0.5 text-[15px] leading-snug text-ink">
                  {b.commentary}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
