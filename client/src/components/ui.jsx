const STATUS = {
  live: { label: 'Live', dot: 'bg-live', title: 'Live: receiving every ball' },
  connecting: { label: 'Connecting', dot: 'bg-white/60', title: 'Connecting to the live feed' },
  reconnecting: { label: 'Reconnecting', dot: 'bg-white/70', title: 'Connection lost. Catching up automatically.' },
  offline: { label: 'Offline', dot: 'bg-white/45', title: 'You are offline. Scores catch up when you return.' },
};

export function StatusPill({ status = 'connecting' }) {
  const item = STATUS[status] ?? STATUS.connecting;
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase leading-none tracking-[0.12em] text-white"
      title={item.title}
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${item.dot} ${status === 'reconnecting' ? 'motion-safe:animate-pulse' : ''}`}
      />
      {item.label}
    </span>
  );
}

export function ErrorPanel({
  title = 'Something went wrong', message, onRetry, retryLabel = 'Try again',
}) {
  return (
    <section className="panel p-5" role="alert">
      <h2 className="font-score text-2xl font-bold">{title}</h2>
      <p className="mt-1.5 text-sm text-muted">{message}</p>
      {onRetry && (
        <button type="button" className="btn-primary mt-4" onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </section>
  );
}

export function InlineError({ children, id }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="error-box">
      {children}
    </p>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="empty-state">
      <p className="font-score text-xl font-bold text-ink">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 4 }) {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton size-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="skeleton h-3.5" style={{ width: `${78 - i * 8}%` }} />
            <div className="skeleton h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
