import { useEffect, useRef, useState } from 'react';
import {
  Link, useLocation, useNavigate, useSearchParams,
} from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import { useAuth } from '../auth.jsx';
import { api } from '../api/client.js';
import { usePageTitle } from '../hooks/usePageTitle.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeNext(location, searchParams) {
  const candidates = [location.state?.from, searchParams.get('next')];
  for (const value of candidates) {
    if (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
      && !value.startsWith('/login') && !value.startsWith('/signup')) {
      return value;
    }
  }
  return '/';
}

export default function AuthPage({ mode }) {
  const isLogin = mode === 'login';
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user, login, signup } = useAuth();
  const next = safeNext(location, searchParams);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null); // 'form' | 'demo' | null
  const [demo, setDemo] = useState(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const nameRef = useRef(null);

  usePageTitle(isLogin ? 'Log in — Krikbuzz Live' : 'Create account — Krikbuzz Live');

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    api('/api/config', { withAuth: false, signal: controller.signal })
      .then((data) => { if (!cancelled) setDemo(data?.demoLogin ?? null); })
      .catch(() => { /* demo login is optional */ });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (user) navigate(next, { replace: true });
  }, [user, next, navigate]);

  if (user) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!isLogin && (cleanName.length < 2 || cleanName.length > 60)) {
      setError('Enter your name (2 to 60 characters).');
      nameRef.current?.focus();
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Enter a valid email address, like fan@example.com.');
      emailRef.current?.focus();
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError('Password must be at least 8 characters.');
      passwordRef.current?.focus();
      return;
    }

    setBusy('form');
    setError('');
    try {
      if (isLogin) await login(cleanEmail, password);
      else await signup({ name: cleanName, email: cleanEmail, password });
      navigate(next, { replace: true });
    } catch (err) {
      setError(err?.message || (isLogin ? 'Could not log you in. Please try again.' : 'Could not create your account. Please try again.'));
    } finally {
      setBusy(null);
    }
  }

  async function handleDemoLogin() {
    if (busy || !demo) return;
    setBusy('demo');
    setError('');
    try {
      await login(demo.email, demo.password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err?.message || 'The demo login is unavailable right now. Please sign up instead.');
    } finally {
      setBusy(null);
    }
  }

  const switchTo = isLogin ? '/signup' : '/login';
  const switchQuery = next !== '/' ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">
          {isLogin ? 'Fan access' : 'Join the stand'}
        </p>
        <h1 className="mt-1.5 font-score text-4xl font-bold leading-none sm:text-5xl">
          {isLogin ? 'Log in to Krikbuzz Live' : 'Create your fan account'}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">
          {isLogin
            ? 'Come back to the match to call the next over, join the chat and ask about the data.'
            : 'Predict overs, join the match chat and ask questions answered from the ball-by-ball data.'}
        </p>

        <section className="panel mt-6 p-5 sm:p-6" aria-label={isLogin ? 'Log in form' : 'Sign up form'}>
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {!isLogin && (
              <div>
                <label htmlFor="name" className="block text-sm font-semibold text-ink">
                  Display name
                </label>
                <input
                  ref={nameRef}
                  id="name"
                  name="name"
                  type="text"
                  className="field mt-1.5"
                  placeholder="How you appear on the leaderboard"
                  autoComplete="name"
                  maxLength={60}
                  value={name}
                  onChange={(event) => { setName(event.target.value); if (error) setError(''); }}
                  aria-invalid={error && name.trim().length < 2 ? 'true' : undefined}
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-ink">
                Email
              </label>
              <input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                inputMode="email"
                className="field mt-1.5"
                placeholder="fan@example.com"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(event) => { setEmail(event.target.value); if (error) setError(''); }}
                aria-invalid={error && !EMAIL_RE.test(email.trim()) ? 'true' : undefined}
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-semibold text-ink">
                Password
              </label>
              <div className="mt-1.5 flex items-stretch gap-2">
                <div className="min-w-0 flex-1">
                  <input
                    ref={passwordRef}
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    className="field"
                    placeholder={isLogin ? 'Your password' : 'At least 8 characters'}
                    autoComplete={isLogin ? 'current-password' : 'new-password'}
                    maxLength={128}
                    value={password}
                    onChange={(event) => { setPassword(event.target.value); if (error) setError(''); }}
                    aria-describedby="password-hint"
                    aria-invalid={error && password.length < 8 ? 'true' : undefined}
                  />
                </div>
                <button
                  type="button"
                  className="btn-quiet shrink-0"
                  aria-pressed={showPassword}
                  aria-controls="password"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <p id="password-hint" className="mt-1.5 text-xs text-muted">
                {isLogin ? 'Passwords are 8 characters or more.' : 'Use 8 characters or more.'}
              </p>
            </div>

            {error && (
              <p role="alert" className="error-box">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary w-full" disabled={Boolean(busy)}>
              {busy === 'form'
                ? (isLogin ? 'Logging in…' : 'Creating account…')
                : (isLogin ? 'Log in' : 'Create account')}
            </button>
          </form>

          {isLogin && demo && (
            <>
              <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
                or
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
              </div>
              <button
                type="button"
                className="btn-quiet w-full"
                disabled={Boolean(busy)}
                onClick={handleDemoLogin}
              >
                {busy === 'demo' ? 'Signing in…' : 'Use demo login'}
              </button>
              <p className="mt-2 text-center text-xs text-muted">
                Opens a ready-made fan account so you can try predicting, chat and Ask.
              </p>
            </>
          )}
        </section>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <p>
            {isLogin ? 'New to Krikbuzz?' : 'Already have a fan account?'}{' '}
            <Link
              to={`${switchTo}${switchQuery}`}
              className="font-semibold text-board underline decoration-board/40 underline-offset-4 hover:decoration-board"
            >
              {isLogin ? 'Create an account' : 'Log in'}
            </Link>
          </p>
          {next !== '/' && (
            <Link
              to={next}
              className="inline-flex min-h-11 items-center font-semibold text-board underline decoration-board/40 underline-offset-4 hover:decoration-board"
            >
              Back to the match
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
