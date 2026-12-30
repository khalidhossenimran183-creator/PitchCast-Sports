import React, { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { DataConnection } from 'peerjs';
import {
  ArrowLeftRight,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  Undo2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BroadcastStatePayload, Language, RemoteAction } from '../types/broadcast';
import { formatOvers, formatTimer, TRANSLATIONS } from '../lib/i18n';
import { getPeerOptions, readTurnFromSearch, SYNC_CHANNEL_NAME } from '../lib/peerStudio';

export const RemoteScorerPage: React.FC = () => {
  const params = new URLSearchParams(window.location.search);
  const hostId = params.get('host') || '';
  const customPeerHost = params.get('peerHost') || '';
  const customPeerPort = Number(params.get('peerPort')) || 9000;
  const turnConfig = readTurnFromSearch(params);

  const [language, setLanguage] = useState<Language>('en');
  const [state, setState] = useState<BroadcastStatePayload | null>(null);
  const [connected, setConnected] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const connRef = useRef<DataConnection | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);

  const t = TRANSLATIONS[language];

  const sendAction = useCallback((action: RemoteAction) => {
    if (connRef.current && connRef.current.open) {
      connRef.current.send(action);
    }
    bcRef.current?.postMessage({ kind: 'ACTION', action });
  }, []);

  const connect = useCallback(() => {
    setConnecting(true);
    setErrorMsg(null);
    peerRef.current?.destroy();

    if (!hostId) {
      setConnecting(false);
      setErrorMsg('Missing ?host=PEER_ID in URL. Scan the Scorer QR code from the Studio.');
      return;
    }

    const peer = new Peer(getPeerOptions(customPeerHost, customPeerPort, turnConfig));
    peerRef.current = peer;

    peer.on('open', () => {
      const conn = peer.connect(hostId, { reliable: true });
      connRef.current = conn;

      conn.on('open', () => {
        setConnected(true);
        setConnecting(false);
        conn.send({ type: 'REQUEST_STATE' } satisfies RemoteAction);
      });

      conn.on('data', (payload) => {
        const msg = payload as { kind?: string; state?: BroadcastStatePayload };
        if (msg?.kind === 'STATE' && msg.state) {
          setState(msg.state);
          setLanguage(msg.state.language);
        }
      });

      conn.on('close', () => {
        setConnected(false);
      });

      conn.on('error', (err) => {
        setErrorMsg(err.message || 'Connection error');
        setConnected(false);
        setConnecting(false);
      });
    });

    peer.on('error', (err) => {
      setErrorMsg(err.message || 'Unable to connect to studio');
      setConnecting(false);
    });
  }, [hostId]);

  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
      bcRef.current = bc;
      bc.onmessage = (event) => {
        const data = event.data as { kind?: string; state?: BroadcastStatePayload };
        if (data?.kind === 'STATE' && data.state) {
          setState(data.state);
          setLanguage(data.state.language);
          setConnected(true);
          setConnecting(false);
        }
      };
      bc.postMessage({ kind: 'ACTION', action: { type: 'REQUEST_STATE' } });
    }

    connect();
    return () => {
      connRef.current?.close();
      peerRef.current?.destroy();
      bcRef.current?.close();
    };
  }, [connect]);

  return (
    <div className="flex min-h-screen flex-col bg-[#080B10] text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 bg-[#0D131D] px-4 py-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-wide text-white">
            {t.scorePageTitle}
          </h1>
          <div className="flex items-center gap-1.5 text-xs">
            {connected ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span className={connected ? 'text-emerald-400' : 'text-amber-300'}>
              {connected ? t.scoreSynced : connecting ? t.scoreWaiting : t.camDisconnected}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!connected && (
            <button
              type="button"
              onClick={connect}
              className="rounded-lg bg-slate-800 p-2 text-slate-200"
              aria-label={t.scoreReconnect}
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200"
          >
            {t.langToggle}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-4">
        {errorMsg && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200">
            {errorMsg}
          </div>
        )}

        {!state ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center text-sm text-slate-400">
            <RefreshCw className="h-7 w-7 animate-spin text-sky-400" />
            <p>{t.scoreWaiting}</p>
            <p className="font-mono-tabular text-xs text-slate-500">Host: {hostId || '—'}</p>
          </div>
        ) : (
          <>
            {/* Sport Switcher */}
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
              {(['cricket', 'football', 'badminton'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => sendAction({ type: 'SET_SPORT', sport: m })}
                  className={`rounded-md py-2 text-xs font-semibold ${
                    state.sport === m ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {m === 'cricket' ? t.cricket : m === 'football' ? t.football : t.badminton}
                </button>
              ))}
            </div>

            {state.sport === 'cricket' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#0D131D] p-5 text-center">
                  <div className="text-xs text-slate-400">
                    {state.cricket.battingTeam} vs {state.cricket.bowlingTeam}
                  </div>
                  <div className="mt-1 font-display text-6xl font-extrabold text-white tabular-nums">
                    {state.cricket.runs}/{state.cricket.wickets}
                  </div>
                  <div className="mt-1 font-mono-tabular text-xl font-semibold text-sky-400">
                    {formatOvers(state.cricket.legalBalls)} / {state.cricket.maxOvers} OV
                  </div>
                  <div className="mt-3 flex justify-center gap-4 text-xs text-slate-300">
                    <span className="text-amber-300">
                      ▸ {state.cricket.batsmen[state.cricket.strikerIndex]?.name} (
                      {state.cricket.batsmen[state.cricket.strikerIndex]?.runs})
                    </span>
                    <span>
                      {state.cricket.batsmen[state.cricket.nonStrikerIndex]?.name} (
                      {state.cricket.batsmen[state.cricket.nonStrikerIndex]?.runs})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_RUN', runs: 0 })}
                    className="min-h-[56px] rounded-xl border border-slate-700 bg-slate-800 font-mono-tabular text-lg font-bold active:scale-95"
                  >
                    +0
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_RUN', runs: 1 })}
                    className="min-h-[56px] rounded-xl border border-slate-700 bg-slate-800 font-mono-tabular text-lg font-bold active:scale-95"
                  >
                    +1
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_RUN', runs: 2 })}
                    className="min-h-[56px] rounded-xl border border-slate-700 bg-slate-800 font-mono-tabular text-lg font-bold active:scale-95"
                  >
                    +2
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_RUN', runs: 3 })}
                    className="min-h-[56px] rounded-xl border border-slate-700 bg-slate-800 font-mono-tabular text-lg font-bold active:scale-95"
                  >
                    +3
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_RUN', runs: 4, isBoundary: true })}
                    className="min-h-[56px] rounded-xl bg-sky-600 font-display text-2xl font-extrabold text-white active:scale-95"
                  >
                    4 · {t.four}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_RUN', runs: 6, isBoundary: true })}
                    className="min-h-[56px] rounded-xl bg-amber-600 font-display text-2xl font-extrabold text-white active:scale-95"
                  >
                    6 · {t.six}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_EXTRA', extra: 'wide' })}
                    className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-900 text-sm font-semibold text-amber-200"
                  >
                    {t.wide}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_EXTRA', extra: 'noball' })}
                    className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-900 text-sm font-semibold text-amber-200"
                  >
                    {t.noBall}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_EXTRA', extra: 'bye' })}
                    className="min-h-[48px] rounded-xl border border-slate-700 bg-slate-900 text-sm font-semibold text-slate-200"
                  >
                    {t.bye}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_WICKET' })}
                    className="min-h-[48px] rounded-xl bg-red-600 text-sm font-bold text-white"
                  >
                    {t.wicket}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_UNDO' })}
                    className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-sm font-medium"
                  >
                    <Undo2 className="h-4 w-4" />
                    {t.undo}
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'CRICKET_SWAP_STRIKE' })}
                    className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 text-sm font-medium"
                  >
                    <ArrowLeftRight className="h-4 w-4" />
                    {t.swapStrike}
                  </button>
                </div>

                {/* Quick Bowler Switcher for Remote Phone Scorer */}
                <div className="rounded-xl border border-slate-800 bg-[#0D131D] p-3">
                  <label className="mb-1.5 block text-xs font-medium text-slate-400">
                    {t.bowler}
                  </label>
                  <select
                    value={state.cricket.bowlers[state.cricket.currentBowlerIndex]?.name || ''}
                    onChange={(e) =>
                      sendAction({ type: 'CRICKET_CHANGE_BOWLER', bowlerName: e.target.value })
                    }
                    className="min-h-[44px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100"
                  >
                    {Array.from(
                      new Set([
                        ...state.cricket.bowlers.map((b) => b.name),
                        ...state.cricket.playingXIB.filter(Boolean),
                      ])
                    ).map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {state.sport === 'football' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-800 bg-[#0D131D] p-5 text-center">
                  <div className="font-mono-tabular text-sm text-sky-400">
                    {state.football.half} · {formatTimer(state.football.seconds)}
                  </div>
                  <div className="mt-2 font-display text-6xl font-extrabold text-white tabular-nums">
                    {state.football.goalsA} - {state.football.goalsB}
                  </div>
                  <button
                    type="button"
                    onClick={() => sendAction({ type: 'FOOTBALL_TIMER_TOGGLE' })}
                    className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-sky-600 px-5 text-sm font-bold text-white"
                  >
                    {state.football.timerRunning ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {state.football.timerRunning ? t.pauseTimer : t.startTimer}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {(['A', 'B'] as const).map((side) => (
                    <div key={side} className="space-y-2 rounded-xl border border-slate-800 bg-[#0D131D] p-3">
                      <div className="truncate text-center text-sm font-bold">
                        {side === 'A' ? state.football.teamA : state.football.teamB}
                      </div>
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'FOOTBALL_GOAL', team: side })}
                        className="min-h-[52px] w-full rounded-xl bg-emerald-600 text-base font-bold text-white"
                      >
                        +1 {t.goal}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'FOOTBALL_CARD', team: side, card: 'yellow' })}
                        className="min-h-[44px] w-full rounded-lg bg-yellow-500 text-xs font-bold text-slate-950"
                      >
                        {t.yellowCard}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendAction({ type: 'FOOTBALL_CARD', team: side, card: 'red' })}
                        className="min-h-[44px] w-full rounded-lg bg-red-600 text-xs font-bold text-white"
                      >
                        {t.redCard}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {state.sport === 'badminton' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-center">
                  {(['A', 'B'] as const).map((side) => {
                    const idx = state.badminton.currentSetIndex;
                    const pts = state.badminton.sets[idx]?.[side === 'A' ? 0 : 1] ?? 0;
                    const name = side === 'A' ? state.badminton.teamA : state.badminton.teamB;
                    return (
                      <div key={side} className="rounded-xl border border-slate-800 bg-[#0D131D] p-4">
                        <div className="truncate text-sm font-semibold">{name}</div>
                        <div className="my-2 font-display text-6xl font-extrabold text-sky-400 tabular-nums">
                          {pts}
                        </div>
                        <button
                          type="button"
                          onClick={() => sendAction({ type: 'BADMINTON_POINT', team: side })}
                          className="min-h-[52px] w-full rounded-xl bg-sky-600 text-sm font-bold text-white"
                        >
                          {t.point}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => sendAction({ type: 'BADMINTON_UNDO' })}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 text-sm font-medium"
                >
                  <Undo2 className="h-4 w-4" />
                  {t.undo}
                </button>
              </div>
            )}

            {/* Instant Slow-Mo Replay Trigger from Phone */}
            <button
              type="button"
              onClick={() => sendAction({ type: 'TRIGGER_REPLAY' })}
              className="mt-auto flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-amber-600 text-base font-bold text-white active:bg-amber-500"
            >
              <Rewind className="h-5 w-5" />
              {t.replay} ({t.slowMoBadge})
            </button>
          </>
        )}
      </main>
    </div>
  );
};
