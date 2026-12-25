import {
  useEffect, useRef, useState,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth.jsx';

const EXAMPLES = [
  'What is the score?',
  'Who is the top scorer?',
  'What happened in the last over?',
  'How many sixes have been hit?',
];

export default function AskPanel({ matchId }) {
  const { user } = useAuth();
  const location = useLocation();
  const [items, setItems] = useState([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);
  const answerRefs = useRef(new Map());
  const pendingFocusRef = useRef(null);
  const nextIdRef = useRef(1);

  useEffect(() => {
    const id = pendingFocusRef.current;
    if (!id) return;
    const el = answerRefs.current.get(id);
    if (el) {
      pendingFocusRef.current = null;
      // Move keyboard and screen-reader focus to the new answer; scroll the
      // least amount that keeps the whole answer and the input clear of the
      // sticky scoreboard.
      el.focus({ preventScroll: true });
      const board = document.querySelector('header.board');
      const safeTop = (board?.getBoundingClientRect().height ?? 0) + 16;
      const viewBottom = window.innerHeight - 16;
      const rect = el.getBoundingClientRect();
      let delta = 0;
      if (rect.height <= viewBottom - safeTop) {
        if (rect.top < safeTop) delta = rect.top - safeTop;
        else if (rect.bottom > viewBottom) delta = rect.bottom - viewBottom;
      } else {
        delta = rect.top - safeTop;
      }
      if (delta !== 0) window.scrollBy({ top: delta, behavior: 'auto' });
    }
  }, [items]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items.length]);

  async function ask(raw) {
    if (asking) return;
    const clean = raw.trim();
    if (!clean) {
      setError('Type a question about this match first.');
      return;
    }
    setAsking(true);
    setError('');
    try {
      const data = await api(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
        method: 'POST',
        body: { question: clean },
      });
      const id = nextIdRef.current;
      nextIdRef.current += 1;
      pendingFocusRef.current = id;
      setItems((prev) => [...prev, { id, question: clean, answer: data.answer }]);
      setQuestion((prev) => (prev.trim() === clean ? '' : prev));
    } catch (err) {
      // 429 and validation errors keep the question so the fan can retry.
      setError(err?.message || 'Your question could not be answered. Please try again.');
    } finally {
      setAsking(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    ask(question);
  }

  const loginTo = `/login?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`;

  return (
    <section className="panel overflow-hidden" aria-labelledby="ask-heading">
      <header className="border-b border-line px-4 py-3">
        <h2 id="ask-heading" className="font-score text-xl font-bold uppercase tracking-wide">
          Ask the match
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">
          Answers are grounded in this match&apos;s stored ball data. If it cannot answer, it says so.
        </p>
      </header>

      {!user ? (
        <div className="px-4 py-4">
          <div className="flex flex-wrap gap-2" aria-hidden="true">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                disabled
                tabIndex={-1}
                className="min-h-11 cursor-not-allowed rounded-full border border-line bg-paper px-3 text-left text-sm font-medium text-muted opacity-70"
              >
                {example}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-3 rounded-lg bg-paper px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-snug text-muted">
              Log in to ask about the score, a player or an over.
            </p>
            <Link to={loginTo} className="btn-primary btn-sm inline-flex shrink-0 items-center justify-center no-underline">
              Log in to ask
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="px-4 py-4">
            <form onSubmit={handleSubmit} noValidate>
              <label htmlFor="ask-question" className="text-sm font-semibold text-ink">
                Your question
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <input
                    id="ask-question"
                    name="question"
                    type="text"
                    className="field"
                    placeholder="Ask about this match"
                    autoComplete="off"
                    enterKeyHint="send"
                    maxLength={300}
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={error ? 'ask-error' : undefined}
                  />
                </div>
                <button
                  type="submit"
                  className="btn-primary btn-sm min-w-[5.5rem] shrink-0"
                  disabled={asking || question.trim().length === 0}
                >
                  {asking ? 'Asking' : 'Ask'}
                </button>
              </div>
              {error && (
                <p id="ask-error" role="alert" className="error-box mt-2">
                  {error}
                </p>
              )}
            </form>

            <div className="mt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                Try a question
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="min-h-11 rounded-full border border-line bg-paper px-3 text-left text-sm font-medium text-ink hover:border-board hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={asking}
                    onClick={() => ask(example)}
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>

            {asking && (
              <p className="mt-3 text-sm text-muted" aria-hidden="true">
                Checking the ball-by-ball data…
              </p>
            )}
          </div>

          <div className="border-t border-line px-4 py-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Answers
            </h3>
            {items.length === 0 ? (
              <div className="empty-state">
                <p className="font-score text-lg font-bold">Nothing asked yet</p>
                <p className="max-w-sm text-sm text-muted">
                  Ask your first question above, or pick one of the examples.
                </p>
              </div>
            ) : (
              <ul
                ref={listRef}
                aria-label="Your questions and answers"
                className="chat-list mt-2 max-h-[22rem] divide-y divide-line overflow-y-auto"
              >
                {items.map((item) => (
                  <li
                    key={item.id}
                    tabIndex={-1}
                    ref={(el) => {
                      if (el) answerRefs.current.set(item.id, el);
                      else answerRefs.current.delete(item.id);
                    }}
                    className="py-3 first:pt-1 last:pb-1"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">
                      You asked
                    </p>
                    <p className="mt-0.5 break-words text-[15px] font-semibold leading-snug text-ink">
                      {item.question}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border-l-4 border-live bg-paper px-3 py-2.5 text-[15px] leading-snug text-ink">
                      {item.answer}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
