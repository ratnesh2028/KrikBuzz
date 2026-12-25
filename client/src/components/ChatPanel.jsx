import {
  useEffect, useMemo, useRef, useState,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import { SkeletonRows } from './ui.jsx';

function formatTime(ts) {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function Bubble({ msg, own }) {
  const time = formatTime(msg.ts);
  return (
    <li className={`flex ${own ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[86%] ${own ? 'text-right' : 'text-left'}`}>
        <p className="mb-0.5 text-[11px] leading-tight text-muted">
          <span className="font-semibold">{own ? 'You' : msg.name}</span>
          {time && (
            <>
              {' '}
              <span aria-hidden="true">·</span>
              {' '}
              <time dateTime={msg.ts}>{time}</time>
            </>
          )}
        </p>
        <p
          className={`inline-block whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-left text-[15px] leading-snug ${
            own
              ? 'rounded-br-sm bg-board text-white'
              : 'rounded-bl-sm border border-line bg-paper text-ink'
          }`}
        >
          {msg.text}
        </p>
      </div>
    </li>
  );
}

export default function ChatPanel({
  matchId, liveChats, active = true,
}) {
  const { user } = useAuth();
  const location = useLocation();
  const [messages, setMessages] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [unread, setUnread] = useState(0);

  const listRef = useRef(null);
  const inputRef = useRef(null);
  const atBottomRef = useRef(true);
  const forceScrollRef = useRef(false);
  const prevCountRef = useRef(0);
  const sendingRef = useRef(false);
  const pendingRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    (async () => {
      try {
        const data = await api(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
          signal: controller.signal,
        });
        if (cancelled) return;
        setMessages(Array.isArray(data.chats) ? data.chats : []);
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setLoadError(err?.message || 'Could not load the chat.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [matchId, reloadKey]);

  const merged = useMemo(() => {
    const map = new Map();
    for (const row of messages ?? []) map.set(row.id, row);
    for (const row of liveChats ?? []) if (row?.id) map.set(row.id, row);
    return [...map.values()].sort((a, b) => (
      new Date(a.ts).getTime() - new Date(b.ts).getTime() || String(a.id).localeCompare(String(b.id))
    ));
  }, [messages, liveChats]);

  // Auto-scroll only when the reader is already at the bottom; otherwise count
  // what arrived and offer a jump button.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const previous = prevCountRef.current;
    prevCountRef.current = merged.length;
    if (previous === 0 || forceScrollRef.current || atBottomRef.current) {
      forceScrollRef.current = false;
      el.scrollTop = el.scrollHeight;
      atBottomRef.current = true;
      setUnread(0);
    } else if (merged.length > previous) {
      setUnread((count) => count + (merged.length - previous));
    }
  }, [merged]);

  // When the tab becomes visible again after being hidden, honour where the
  // reader was: pinned to the latest message, or still reading older ones.
  useEffect(() => {
    if (!active) return;
    const el = listRef.current;
    if (el && atBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setUnread(0);
    }
  }, [active]);

  function handleScroll() {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 56;
    atBottomRef.current = nearBottom;
    if (nearBottom && unread > 0) setUnread(0);
  }

  function jumpToLatest() {
    const el = listRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    atBottomRef.current = true;
    setUnread(0);
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }

  useEffect(() => () => {
    sendingRef.current = false;
    pendingRef.current = null;
  }, []);

  async function deliver(clean) {
    sendingRef.current = true;
    setSending(true);
    setSendError('');
    try {
      const data = await api(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
        method: 'POST',
        body: { text: clean },
      });
      const saved = data.chat;
      forceScrollRef.current = true;
      if (saved?.id) {
        setMessages((prev) => {
          const rows = prev ?? [];
          return rows.some((row) => row.id === saved.id) ? rows : [...rows, saved];
        });
      }
    } catch (err) {
      // 422 and 429 arrive here: put back what the fan typed and show why.
      setSendError(err?.message || 'Your message could not be sent. Please try again.');
      setText((current) => (current.trim() === '' ? clean : current));
    } finally {
      const next = pendingRef.current;
      pendingRef.current = null;
      if (next) {
        deliver(next);
      } else {
        sendingRef.current = false;
        setSending(false);
        window.requestAnimationFrame(() => inputRef.current?.focus());
      }
    }
  }

  function handleSend(event) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean) {
      setSendError('Type a message before sending.');
      inputRef.current?.focus();
      return;
    }
    // Clear at submit time so a reply or error for this message never wipes
    // text the fan typed while it was in flight. One follow-up can queue.
    setText('');
    if (sendingRef.current) {
      pendingRef.current = clean;
      return;
    }
    deliver(clean);
  }

  const loginTo = `/login?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`;
  const showList = !(loading && messages === null) && !(loadError && messages === null) && merged.length > 0;

  return (
    <section className="panel chat-panel flex flex-col" aria-labelledby="chat-heading">
      <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2 id="chat-heading" className="font-score text-xl font-bold uppercase tracking-wide">
          Match chat
        </h2>
        <span className="text-xs text-muted">5 messages per 10s</span>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col">
        {loading && messages === null && (
          <div aria-busy="true">
            <span className="sr-only">Loading chat messages</span>
            <SkeletonRows rows={3} />
          </div>
        )}

        {loadError && messages === null && !loading && (
          <div className="empty-state flex-1" role="alert">
            <p className="font-score text-xl font-bold">Chat unavailable</p>
            <p className="max-w-sm text-sm text-muted">{loadError}</p>
            <button
              type="button"
              className="btn-primary mt-2"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !loadError && messages !== null && merged.length === 0 && (
          <div className="empty-state flex-1">
            <p className="font-score text-xl font-bold">No messages yet</p>
            <p className="max-w-sm text-sm text-muted">
              {user
                ? 'Say hello to the other fans watching this match.'
                : 'Log in to be the first fan in the conversation.'}
            </p>
          </div>
        )}

        {showList && (
          <ul
            ref={listRef}
            onScroll={handleScroll}
            aria-label="Chat messages, oldest first"
            className="chat-list min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4"
          >
            {merged.map((msg) => (
              <Bubble key={msg.id} msg={msg} own={Boolean(user?.id) && msg.userId === user.id} />
            ))}
          </ul>
        )}

        {loadError && messages !== null && (
          <div className="flex items-center justify-between gap-2 border-b border-line bg-wicket/5 px-4 py-2 text-xs font-medium text-wicket" role="alert">
            <span>Could not refresh chat.</span>
            <button
              type="button"
              className="min-h-11 font-semibold underline underline-offset-2"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              Retry
            </button>
          </div>
        )}

        {unread > 0 && (
          <button
            type="button"
            className="btn-primary btn-sm absolute bottom-3 left-1/2 z-10 -translate-x-1/2 shadow-lg"
            onClick={jumpToLatest}
          >
            {unread === 1 ? '1 new message' : `${unread} new messages`}
          </button>
        )}
      </div>

      {user ? (
        <form onSubmit={handleSend} noValidate aria-busy={sending ? 'true' : undefined} className="border-t border-line bg-white p-3">
          <label htmlFor="chat-message" className="sr-only">Chat message</label>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <input
                ref={inputRef}
                id="chat-message"
                name="message"
                type="text"
                className="field"
                placeholder="Message the match"
                autoComplete="off"
                enterKeyHint="send"
                maxLength={300}
                value={text}
                onChange={(event) => setText(event.target.value)}
                aria-invalid={sendError ? 'true' : undefined}
                aria-describedby={sendError ? 'chat-error' : undefined}
              />
            </div>
            <button
              type="submit"
              className="btn-primary btn-sm min-w-[5.5rem] shrink-0"
              disabled={text.trim().length === 0}
            >
              {sending ? 'Sending' : 'Send'}
            </button>
          </div>
          {sendError && (
            <p id="chat-error" role="alert" className="error-box mt-2">
              {sendError}
            </p>
          )}
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-paper px-3 py-3">
          <p className="text-sm leading-snug text-muted">
            Log in to join the chat.
          </p>
          <Link to={loginTo} className="btn-primary btn-sm inline-flex shrink-0 items-center no-underline">
            Log in to chat
          </Link>
        </div>
      )}
    </section>
  );
}
