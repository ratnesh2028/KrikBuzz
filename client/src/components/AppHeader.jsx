import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function AppHeader() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup';
  const here = `${location.pathname}${location.search}`;
  const next = !isAuthPage && here !== '/' ? `?next=${encodeURIComponent(here)}` : '';

  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-2 px-4">
        <Link
          to="/"
          className="flex min-h-11 shrink-0 items-center gap-2 text-ink no-underline"
          aria-label="Krikbuzz Live home"
        >
          <span className="brand-mark" aria-hidden="true">K</span>
          <span className="font-score text-xl font-bold leading-none tracking-tight sm:text-2xl">
            Krikbuzz
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            Live
          </span>
        </Link>

        <nav aria-label="Account" className="flex items-center gap-2">
          {user ? (
            <>
              <span className="hidden max-w-40 truncate text-sm text-muted sm:inline">
                {user.name}
              </span>
              <button type="button" className="btn-quiet btn-sm" onClick={logout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to={`/login${next}`} className="btn-quiet btn-sm inline-flex items-center no-underline">
                Log in
              </Link>
              <Link to={`/signup${next}`} className="btn-primary btn-sm inline-flex items-center no-underline">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
