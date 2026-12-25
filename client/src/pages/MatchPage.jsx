import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AppHeader from '../components/AppHeader.jsx';
import Scoreboard, { BoardSkeleton } from '../components/Scoreboard.jsx';
import TabBar from '../components/TabBar.jsx';
import FeedPanel from '../components/FeedPanel.jsx';
import PredictPanel from '../components/PredictPanel.jsx';
import LeaderboardPanel from '../components/LeaderboardPanel.jsx';
import ChatPanel from '../components/ChatPanel.jsx';
import AskPanel from '../components/AskPanel.jsx';
import { ErrorPanel } from '../components/ui.jsx';
import { api } from '../api/client.js';
import { useAuth } from '../auth.jsx';
import { useMatchSocket } from '../hooks/useMatchSocket.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { buildBoardModel } from '../lib/cricket.js';

const ALL_TABS = [
  { id: 'commentary', label: 'Commentary' },
  { id: 'predict', label: 'Predict' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'chat', label: 'Chat' },
  { id: 'ask', label: 'Ask' },
];
const SIDE_TABS = ALL_TABS.filter((tab) => tab.id !== 'commentary');
const TAB_IDS = ALL_TABS.map((tab) => tab.id);

function MatchSkeleton() {
  return (
    <>
      <BoardSkeleton />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-4" aria-busy="true">
        <span className="sr-only">Loading the match centre</span>
        <div className="panel flex items-center gap-1 p-2" aria-hidden="true">
          {ALL_TABS.map((tab) => (
            <div key={tab.id} className="skeleton h-7 flex-1" />
          ))}
        </div>
        <div className="panel mt-4" aria-hidden="true">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="skeleton h-5 w-32" />
            <div className="skeleton h-3 w-20" />
          </div>
          <div className="space-y-5 p-4">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-start gap-3">
                <div className="skeleton h-4 w-8" />
                <div className="skeleton size-9 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="skeleton h-4" style={{ width: `${84 - row * 9}%` }} />
                  <div className="skeleton h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

export default function MatchPage({ matchId }) {
  const { user } = useAuth();
  const desktop = useMediaQuery('(min-width: 1024px)');
  const shortViewport = useMediaQuery('(max-height: 760px)');
  const veryShort = useMediaQuery('(max-height: 620px)');
  const [scrolled, setScrolled] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeTab = TAB_IDS.includes(requestedTab) ? requestedTab : 'commentary';
  const sideTab = activeTab === 'commentary' ? 'predict' : activeTab;

  const selectTab = useCallback((id) => {
    if (!TAB_IDS.includes(id)) return;
    const next = new URLSearchParams(searchParams);
    if (id === 'commentary') next.delete('tab');
    else next.set('tab', id);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const [match, setMatch] = useState(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [metaError, setMetaError] = useState(null);
  const [metaKey, setMetaKey] = useState(0);

  const [liveChats, setLiveChats] = useState([]);
  const [boardEvent, setBoardEvent] = useState(null);

  const handleSocketMessage = useCallback((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'chat' && msg.id) {
      setLiveChats((prev) => {
        if (prev.some((row) => row.id === msg.id)) return prev;
        return [...prev, msg].slice(-80);
      });
    } else if (msg.type === 'leaderboard') {
      setBoardEvent(msg);
    }
  }, []);

  const {
    balls, status, initialLoading, initialError, stateMessage, newSeq, retry: retrySocket,
  } = useMatchSocket(matchId, { onMessage: handleSocketMessage });

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setMetaLoading(true);
    setMetaError(null);
    (async () => {
      try {
        const data = await api('/api/matches', { signal: controller.signal });
        if (cancelled) return;
        const list = Array.isArray(data.matches) ? data.matches : [];
        const found = list.find((item) => item.id === matchId) ?? null;
        if (!found) {
          setMatch(null);
          setMetaError('That match is not on the card right now.');
        } else {
          setMatch(found);
        }
      } catch (err) {
        if (cancelled || err?.name === 'AbortError') return;
        setMetaError(err?.message || 'Could not load the match details.');
      } finally {
        if (!cancelled) setMetaLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [matchId, metaKey]);

  useEffect(() => {
    setLiveChats([]);
    setBoardEvent(null);
  }, [matchId]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 56);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const meta = useMemo(() => {
    if (!match) return null;
    if (!stateMessage) return match;
    return {
      ...match,
      cycle: stateMessage.cycle,
      target: stateMessage.target,
      open: stateMessage.open,
      lastScored: stateMessage.lastScored,
    };
  }, [match, stateMessage]);

  const model = useMemo(() => buildBoardModel({
    balls,
    cycle: meta?.cycle ?? 0,
    meta,
    teams: match?.teams,
    squads: match?.squads,
    newSeq,
  }), [balls, meta, match, newSeq]);

  const teamLine = match?.teams?.length === 2 ? `${match.teams[0]} v ${match.teams[1]}` : 'Live match';
  usePageTitle(`${teamLine} — Krikbuzz Live`);

  const bootLoading = initialLoading || metaLoading;
  const bootError = !bootLoading ? (initialError || metaError) : null;
  const cycleNow = model.effectiveCycle;
  const open = stateMessage?.open ?? match?.open ?? null;
  const lastScored = stateMessage?.lastScored ?? null;
  const compact = veryShort || (shortViewport && scrolled);
  const summary = model.lastBall ? model.summary : '';
  const asideHidden = !desktop && activeTab === 'commentary';

  const retryAll = () => {
    setMetaKey((key) => key + 1);
    retrySocket();
  };

  function renderSidePanel(id) {
    if (id === 'predict') {
      return (
        <PredictPanel matchId={matchId} cycle={cycleNow} open={open} lastScored={lastScored} />
      );
    }
    if (id === 'leaderboard') {
      return (
        <LeaderboardPanel matchId={matchId} cycle={cycleNow} user={user} boardEvent={boardEvent} />
      );
    }
    if (id === 'chat') {
      const chatActive = desktop ? sideTab === 'chat' : activeTab === 'chat' && !asideHidden;
      return <ChatPanel matchId={matchId} liveChats={liveChats} active={chatActive} />;
    }
    if (id === 'ask') return <AskPanel matchId={matchId} />;
    return null;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <p className="sr-only" aria-live="polite" aria-atomic="true">{summary}</p>

      {bootLoading && <MatchSkeleton />}

      {!bootLoading && bootError && (
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-10">
          <ErrorPanel
            title="We couldn't load the live match"
            message={bootError}
            onRetry={retryAll}
            retryLabel="Try again"
          />
        </main>
      )}

      {!bootLoading && !bootError && (
        <>
          <Scoreboard model={model} status={status} newSeq={newSeq} compact={compact} />

          {status !== 'live' && (
            <p className="border-b border-line bg-white px-4 py-2 text-center text-sm text-muted">
              {status === 'offline'
                ? 'You are offline. The score will catch up when you reconnect.'
                : status === 'reconnecting'
                  ? 'Connection lost. Catching up from the last ball received…'
                  : 'Connecting to the live feed…'}
            </p>
          )}

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-4">
            {!desktop && (
              <TabBar
                tabs={ALL_TABS}
                selected={activeTab}
                onSelect={selectTab}
                idPrefix="main"
                label="Match centre sections"
                panelId={(id) => (id === 'commentary' ? 'panel-commentary' : `panel-${id}`)}
                mobile
                className="mb-4"
              />
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
              <div className="min-w-0" hidden={!desktop && activeTab !== 'commentary'}>
                <div
                  id="panel-commentary"
                  role={desktop ? undefined : 'tabpanel'}
                  aria-labelledby={desktop ? undefined : 'tab-main-commentary'}
                >
                  <FeedPanel model={model} newSeq={newSeq} />
                </div>
              </div>

              <aside className="min-w-0" aria-label="Match side panels" hidden={asideHidden}>
                {desktop ? (
                  <>
                    <TabBar
                      tabs={SIDE_TABS}
                      selected={sideTab}
                      onSelect={selectTab}
                      idPrefix="side"
                      label="Match side panels"
                      panelId="panel-side"
                      className="mb-4"
                    />
                    <div id="panel-side" role="tabpanel" aria-labelledby={`tab-side-${sideTab}`}>
                      {SIDE_TABS.map((tab) => (
                        <div key={tab.id} hidden={sideTab !== tab.id}>
                          {renderSidePanel(tab.id)}
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  SIDE_TABS.map((tab) => (
                    <div
                      key={tab.id}
                      id={`panel-${tab.id}`}
                      role="tabpanel"
                      aria-labelledby={`tab-main-${tab.id}`}
                      hidden={activeTab !== tab.id}
                    >
                      {renderSidePanel(tab.id)}
                    </div>
                  ))
                )}
              </aside>
            </div>
          </main>
        </>
      )}
    </div>
  );
}
