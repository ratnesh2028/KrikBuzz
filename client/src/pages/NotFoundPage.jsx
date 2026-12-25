import { Link } from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';

export default function NotFoundPage({
  title = 'Page not found',
  message = 'That page has gone for a boundary. Head back to the match centre to see what is live.',
}) {
  usePageTitle(`${title} — Krikbuzz Live`);
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <p className="font-score text-7xl font-bold leading-none text-board" aria-hidden="true">
          404
        </p>
        <h1 className="mt-3 font-score text-4xl font-bold leading-none">{title}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">{message}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/" className="btn-primary inline-flex items-center no-underline">
            Back to the match centre
          </Link>
        </div>
      </main>
    </div>
  );
}
