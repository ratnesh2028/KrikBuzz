import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';

const MAX_BALLS = 200;
const BACKOFF_MS = [500, 1000, 2000, 4000, 8000];

// One socket for the whole match page. REST gives the baseline once; the socket
// resumes from the highest seq already seen, so no ball is missed or doubled.
export function useMatchSocket(matchId, { onMessage } = {}) {
  const [balls, setBalls] = useState([]);
  const [status, setStatus] = useState('connecting');
  const [initialLoading, setInitialLoading] = useState(true);
  const [initialError, setInitialError] = useState(null);
  const [stateMessage, setStateMessage] = useState(null);
  const [newSeq, setNewSeq] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    let disposed = false;
    let ws = null;
    let reconnectTimer = null;
    let attempt = 0;
    let abort = null;
    const lastSeqRef = { current: 0 };

    setBalls([]);
    setStateMessage(null);
    setNewSeq(null);
    setInitialError(null);
    setInitialLoading(true);
    setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'connecting');

    function connect() {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatus('offline');
        return;
      }
      setStatus((prev) => (prev === 'connecting' ? 'connecting' : 'reconnecting'));
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      let socket;
      try {
        socket = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }
      ws = socket;

      socket.onopen = () => {
        if (disposed || ws !== socket) { socket.close(); return; }
        attempt = 0;
        setStatus('live');
        setInitialError(null);
      };

      socket.onmessage = (event) => {
        if (disposed || ws !== socket) return;
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (msg.type === 'ball') {
          if (!Number.isInteger(msg.seq) || msg.seq <= lastSeqRef.current) return;
          lastSeqRef.current = msg.seq;
          setBalls((prev) => [...prev, msg].slice(-MAX_BALLS));
          setNewSeq(msg.seq);
          setInitialError(null);
          return;
        }
        if (msg.type === 'commentary') {
          setBalls((prev) => prev.map((b) => (b.seq === msg.seq ? { ...b, commentary: msg.line } : b)));
        }
        if (msg.type === 'state') setStateMessage(msg);
        onMessageRef.current?.(msg);
      };

      socket.onclose = () => {
        if (disposed || ws !== socket) return;
        ws = null;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setStatus('offline');
          return;
        }
        scheduleReconnect();
      };

      socket.onerror = () => { /* onclose runs next */ };
    }

    function scheduleReconnect() {
      if (disposed || reconnectTimer) return;
      setStatus('reconnecting');
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
      attempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    }

    function closeSocketSilently() {
      if (!ws) return;
      const old = ws;
      ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onclose = null;
      old.onerror = null;
      try { old.close(); } catch { /* already closed */ }
    }

    function handleOffline() {
      if (disposed) return;
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      setStatus('offline');
      closeSocketSilently();
    }

    function handleOnline() {
      if (disposed) return;
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        if (ws.readyState === WebSocket.OPEN) setStatus('live');
        return;
      }
      closeSocketSilently();
      attempt = 0;
      connect();
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    (async () => {
      abort = new AbortController();
      try {
        const data = await api(`/api/matches/${encodeURIComponent(matchId)}/balls?since=0`, {
          signal: abort.signal,
        });
        if (disposed) return;
        const list = Array.isArray(data?.balls) ? data.balls : [];
        const highest = list.reduce((max, b) => (Number.isInteger(b.seq) && b.seq > max ? b.seq : max), 0);
        lastSeqRef.current = highest;
        setBalls(list.slice(-MAX_BALLS));
        setInitialLoading(false);
        setInitialError(null);
        connect();
      } catch (error) {
        if (disposed || error?.name === 'AbortError') return;
        setInitialLoading(false);
        setInitialError(error?.message || 'Could not load the match.');
        setStatus('offline');
      }
    })();

    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      abort?.abort();
      closeSocketSilently();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [matchId, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);

  return {
    balls, status, initialLoading, initialError, stateMessage, newSeq, retry,
  };
}
