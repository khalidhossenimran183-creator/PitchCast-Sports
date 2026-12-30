import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Undo2,
  Users,
} from 'lucide-react';
import {
  BadmintonState,
  CricketState,
  FootballHalf,
  FootballState,
  Language,
  SportMode,
} from '../types/broadcast';
import { formatOvers, formatTimer, TRANSLATIONS } from '../lib/i18n';

interface ScoreboardPanelProps {
  language: Language;
  sport: SportMode;
  cricket: CricketState;
  football: FootballState;
  badminton: BadmintonState;
  overCompletePrompt: boolean;
  onSportChange: (sport: SportMode) => void;
  // Cricket
  onCricketRun: (runs: number) => void;
  onCricketExtra: (extra: 'wide' | 'noball' | 'bye') => void;
  onCricketWicket: () => void;
  onCricketUndo: () => void;
  onCricketSwapStrike: () => void;
  onCricketSecondInnings: () => void;
  onCricketUpdate: (patch: Partial<CricketState>) => void;
  onCricketChangeBowler: (bowlerName: string) => void;
  onCricketSetBatter: (slot: 'striker' | 'nonStriker', batterName: string) => void;
  onCricketReset: () => void;
  // Football
  onFootballGoal: (team: 'A' | 'B', player?: string) => void;
  onFootballCard: (team: 'A' | 'B', card: 'yellow' | 'red', player?: string) => void;
  onFootballSub: (team: 'A' | 'B', playerIn: string, playerOut: string) => void;
  onFootballToggleTimer: () => void;
  onFootballResetTimer: () => void;
  onFootballUpdate: (patch: Partial<FootballState>) => void;
  // Badminton
  onBadmintonPoint: (team: 'A' | 'B') => void;
  onBadmintonUndo: () => void;
  onBadmintonNextSet: () => void;
  onBadmintonSwitchServer: () => void;
  onBadmintonUpdate: (patch: Partial<BadmintonState>) => void;
  onBadmintonReset: () => void;
}

const HALVES: FootballHalf[] = [
  '1st Half',
  'Half Time',
  '2nd Half',
  'Extra Time',
  'Full Time',
];

export const ScoreboardPanel: React.FC<ScoreboardPanelProps> = ({
  language,
  sport,
  cricket,
  football,
  badminton,
  overCompletePrompt,
  onSportChange,
  onCricketRun,
  onCricketExtra,
  onCricketWicket,
  onCricketUndo,
  onCricketSwapStrike,
  onCricketSecondInnings,
  onCricketUpdate,
  onCricketChangeBowler,
  onCricketSetBatter,
  onCricketReset,
  onFootballGoal,
  onFootballCard,
  onFootballSub,
  onFootballToggleTimer,
  onFootballResetTimer,
  onFootballUpdate,
  onBadmintonPoint,
  onBadmintonUndo,
  onBadmintonNextSet,
  onBadmintonSwitchServer,
  onBadmintonUpdate,
  onBadmintonReset,
}) => {
  const t = TRANSLATIONS[language];
  const [fbPlayer, setFbPlayer] = useState('');
  const [subOut, setSubOut] = useState('');
  const [drawer, setDrawer] = useState<'none' | 'teams' | 'squad'>('none');
  const [squadSide, setSquadSide] = useState<'batting' | 'bowling'>('batting');
  const [newBowlerName, setNewBowlerName] = useState('');

  const striker = cricket.batsmen[cricket.strikerIndex];
  const nonStriker = cricket.batsmen[cricket.nonStrikerIndex];
  const bowler = cricket.bowlers[cricket.currentBowlerIndex];

  // Combine bowling team XI + any ad-hoc bowlers already added
  const availableBowlers = Array.from(
    new Set([
      ...cricket.bowlers.map((b) => b.name),
      ...cricket.playingXIB.map((n) => n.trim()).filter(Boolean),
    ])
  );

  // Determine batting order status for each player in playingXIA
  const outNameSet = new Set(
    cricket.batsmen.filter((b) => b.isOut).map((b) => b.name.trim().toLowerCase())
  );
  const strikerKey = striker?.name.trim().toLowerCase() || '';
  const nonStrikerKey = nonStriker?.name.trim().toLowerCase() || '';

  const nextBatterName =
    cricket.playingXIA.find((name) => {
      const k = name.trim().toLowerCase();
      return k && !outNameSet.has(k) && k !== strikerKey && k !== nonStrikerKey;
    }) || '';

  const updateBatterName = (idx: number, name: string) => {
    const batsmen = cricket.batsmen.map((b, i) => (i === idx ? { ...b, name } : b));
    onCricketUpdate({ batsmen });
  };

  const updateSquadPlayer = (side: 'batting' | 'bowling', idx: number, value: string) => {
    if (side === 'batting') {
      const next = [...cricket.playingXIA];
      next[idx] = value;
      onCricketUpdate({ playingXIA: next });
    } else {
      const next = [...cricket.playingXIB];
      next[idx] = value;
      onCricketUpdate({ playingXIB: next });
    }
  };

  const moveSquadPlayer = (side: 'batting' | 'bowling', idx: number, dir: -1 | 1) => {
    const list = side === 'batting' ? [...cricket.playingXIA] : [...cricket.playingXIB];
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    if (side === 'batting') {
      onCricketUpdate({ playingXIA: list });
    } else {
      onCricketUpdate({ playingXIB: list });
    }
  };

  const handleAddNewBowler = () => {
    const trimmed = newBowlerName.trim();
    if (!trimmed) return;
    onCricketChangeBowler(trimmed);
    if (!cricket.playingXIB.some((p) => p.trim().toLowerCase() === trimmed.toLowerCase())) {
      const emptyIdx = cricket.playingXIB.findIndex((p) => !p.trim());
      if (emptyIdx >= 0) {
        updateSquadPlayer('bowling', emptyIdx, trimmed);
      }
    }
    setNewBowlerName('');
  };

  return (
    <div className="space-y-3.5">
      {/* Sport Segmented Selector */}
      <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900/90 p-1">
        {(['cricket', 'football', 'badminton'] as SportMode[]).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => onSportChange(mode)}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              sport === mode
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {mode === 'cricket' ? t.cricket : mode === 'football' ? t.football : t.badminton}
          </button>
        ))}
      </div>

      {/* CRICKET MODE */}
      {sport === 'cricket' && (
        <div className="space-y-3">
          {/* Live Score Summary */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-400">
                  {cricket.battingTeam} vs {cricket.bowlingTeam}
                </div>
                <div className="font-display text-4xl font-extrabold tracking-tight text-white tabular-nums">
                  {cricket.runs}/{cricket.wickets}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono-tabular text-lg font-bold text-sky-400">
                  {formatOvers(cricket.legalBalls)} / {cricket.maxOvers}
                </div>
                <div className="text-xs text-slate-400">
                  {cricket.target ? `${t.target}: ${cricket.target}` : `Inn ${cricket.innings}`}
                </div>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2 text-xs">
              <div className="truncate text-amber-300">
                ▸ {striker?.name || '—'}{' '}
                <span className="font-mono-tabular text-slate-200">
                  {striker?.runs ?? 0}({striker?.balls ?? 0})
                </span>
              </div>
              <div className="truncate text-right text-slate-300">
                {nonStriker?.name || '—'}{' '}
                <span className="font-mono-tabular text-slate-400">
                  {nonStriker?.runs ?? 0}({nonStriker?.balls ?? 0})
                </span>
              </div>
            </div>

            {nextBatterName && cricket.wickets < 10 && (
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {language === 'bn' ? 'পরবর্তী ব্যাটার:' : 'Next In:'}{' '}
                  <strong className="text-emerald-300">{nextBatterName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSquadSide('batting');
                    setDrawer('squad');
                  }}
                  className="text-sky-400 hover:text-sky-300"
                >
                  {language === 'bn' ? 'ক্রম বদল' : 'Order'}
                </button>
              </div>
            )}
          </div>

          {/* Dedicated Quick Bowler Switcher (Always visible!) */}
          <div
            className={`space-y-2 rounded-lg border p-2.5 transition-colors ${
              overCompletePrompt
                ? 'border-amber-500 bg-amber-950/35'
                : 'border-slate-800 bg-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-200">
                {overCompletePrompt
                  ? language === 'bn'
                    ? 'ওভার শেষ — নতুন বোলার বেছে নিন!'
                    : 'Over Complete — Select Next Bowler!'
                  : `${t.bowler}`}
              </span>
              <span className="font-mono-tabular text-sky-300">
                {bowler?.wickets ?? 0}-{bowler?.runs ?? 0} ({formatOvers(bowler?.balls ?? 0)})
              </span>
            </div>
            <div className="flex gap-1.5">
              <select
                value={bowler?.name || ''}
                onChange={(e) => onCricketChangeBowler(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                aria-label="Select active bowler"
              >
                {availableBowlers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder={language === 'bn' ? 'নতুন বোলারের নাম...' : 'Add bowler name...'}
                value={newBowlerName}
                onChange={(e) => setNewBowlerName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddNewBowler();
                }}
                className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={handleAddNewBowler}
                className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
              >
                <Plus className="h-3 w-3" />
                {language === 'bn' ? 'বোলার' : 'Bowl'}
              </button>
            </div>
          </div>

          {/* Quick Run Buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onCricketRun(0)}
              className="min-h-[42px] rounded-lg border border-slate-700 bg-slate-800 font-mono-tabular text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700 active:scale-[0.98]"
            >
              +0 {t.dot}
            </button>
            <button
              type="button"
              onClick={() => onCricketRun(1)}
              className="min-h-[42px] rounded-lg border border-slate-700 bg-slate-800 font-mono-tabular text-base font-bold text-slate-100 transition-colors hover:bg-slate-700 active:scale-[0.98]"
            >
              +1
            </button>
            <button
              type="button"
              onClick={() => onCricketRun(2)}
              className="min-h-[42px] rounded-lg border border-slate-700 bg-slate-800 font-mono-tabular text-base font-bold text-slate-100 transition-colors hover:bg-slate-700 active:scale-[0.98]"
            >
              +2
            </button>
            <button
              type="button"
              onClick={() => onCricketRun(3)}
              className="min-h-[42px] rounded-lg border border-slate-700 bg-slate-800 font-mono-tabular text-base font-bold text-slate-100 transition-colors hover:bg-slate-700 active:scale-[0.98]"
            >
              +3
            </button>
            <button
              type="button"
              onClick={() => onCricketRun(4)}
              className="min-h-[42px] rounded-lg bg-sky-600 font-display text-xl font-extrabold tracking-wide text-white transition-colors hover:bg-sky-500 active:scale-[0.98]"
            >
              +4 {t.four}
            </button>
            <button
              type="button"
              onClick={() => onCricketRun(6)}
              className="min-h-[42px] rounded-lg bg-amber-600 font-display text-xl font-extrabold tracking-wide text-white transition-colors hover:bg-amber-500 active:scale-[0.98]"
            >
              +6 {t.six}
            </button>
          </div>

          {/* Extras & Wicket */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onCricketExtra('wide')}
              className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-slate-800"
            >
              {t.wide}
            </button>
            <button
              type="button"
              onClick={() => onCricketExtra('noball')}
              className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-slate-800"
            >
              {t.noBall}
            </button>
            <button
              type="button"
              onClick={() => onCricketExtra('bye')}
              className="min-h-[38px] rounded-lg border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
            >
              {t.bye}
            </button>
            <button
              type="button"
              onClick={onCricketWicket}
              className="min-h-[38px] rounded-lg bg-red-600 px-2 text-xs font-bold text-white transition-colors hover:bg-red-500"
            >
              {t.wicket} (+1)
            </button>
          </div>

          {/* Utility actions */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={onCricketUndo}
              disabled={cricket.history.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Undo2 className="h-3.5 w-3.5" />
              {t.undo}
            </button>
            <button
              type="button"
              onClick={onCricketSwapStrike}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {t.swapStrike}
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'squad' ? 'none' : 'squad'))}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap ${
                drawer === 'squad'
                  ? 'border-sky-500 bg-sky-600/20 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-sky-400 hover:bg-slate-800'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              {language === 'bn' ? 'একাদশ ও ক্রম' : 'Squad XI'}
            </button>
            <button
              type="button"
              onClick={() => setDrawer((d) => (d === 'teams' ? 'none' : 'teams'))}
              className={`rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap ${
                drawer === 'teams'
                  ? 'border-sky-500 bg-sky-600/20 text-sky-300'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {t.teamSetup}
            </button>
          </div>

          {/* FULL 11-PLAYER SQUAD & BATTING ORDER DRAWER */}
          {drawer === 'squad' && (
            <div className="space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/80 p-3 text-xs">
              <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setSquadSide('batting')}
                  className={`rounded py-1.5 text-[11px] font-semibold ${
                    squadSide === 'batting' ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {cricket.battingShort} · {language === 'bn' ? 'ব্যাটিং ক্রম' : 'Batting Order'}
                </button>
                <button
                  type="button"
                  onClick={() => setSquadSide('bowling')}
                  className={`rounded py-1.5 text-[11px] font-semibold ${
                    squadSide === 'bowling' ? 'bg-sky-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {cricket.bowlingShort} · {language === 'bn' ? 'বোলিং একাদশ' : 'Bowling XI'}
                </button>
              </div>

              <div className="space-y-1.5">
                {(squadSide === 'batting' ? cricket.playingXIA : cricket.playingXIB).map(
                  (name, idx) => {
                    const key = name.trim().toLowerCase();
                    const isStriker = squadSide === 'batting' && key && key === strikerKey;
                    const isNonStriker = squadSide === 'batting' && key && key === nonStrikerKey;
                    const isOut = squadSide === 'batting' && key && outNameSet.has(key);
                    const isNext =
                      squadSide === 'batting' &&
                      name === nextBatterName &&
                      !isStriker &&
                      !isNonStriker;
                    const isCurrentBowler =
                      squadSide === 'bowling' &&
                      key &&
                      key === bowler?.name.trim().toLowerCase();

                    return (
                      <div key={idx} className="flex items-center gap-1.5">
                        <span className="w-5 shrink-0 font-mono-tabular text-[11px] text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => updateSquadPlayer(squadSide, idx, e.target.value)}
                          className={`min-w-0 flex-1 rounded border px-2 py-1 text-[11px] ${
                            isStriker || isCurrentBowler
                              ? 'border-amber-500/70 bg-amber-950/30 text-amber-200'
                              : isOut
                              ? 'border-slate-800 bg-slate-900/50 text-slate-500'
                              : 'border-slate-700 bg-slate-900 text-slate-100'
                          }`}
                        />

                        {/* Up / Down order buttons */}
                        <button
                          type="button"
                          onClick={() => moveSquadPlayer(squadSide, idx, -1)}
                          disabled={idx === 0}
                          className="rounded border border-slate-800 p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-25"
                          title="Move Up"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSquadPlayer(squadSide, idx, 1)}
                          disabled={idx === 10}
                          className="rounded border border-slate-800 p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-25"
                          title="Move Down"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>

                        {/* Quick Send In / Bowl button */}
                        {squadSide === 'batting' ? (
                          isStriker ? (
                            <span className="w-12 shrink-0 text-center text-[10px] font-bold text-amber-400">
                              *BAT
                            </span>
                          ) : isNonStriker ? (
                            <span className="w-12 shrink-0 text-center text-[10px] font-medium text-sky-400">
                              NS
                            </span>
                          ) : isOut ? (
                            <span className="w-12 shrink-0 text-center text-[10px] text-red-400">
                              OUT
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onCricketSetBatter('striker', name)}
                              className={`w-12 shrink-0 rounded py-1 text-[10px] font-semibold ${
                                isNext
                                  ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                              }`}
                            >
                              {isNext ? 'NEXT' : 'SEND'}
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCricketChangeBowler(name)}
                            className={`w-12 shrink-0 rounded py-1 text-[10px] font-semibold ${
                              isCurrentBowler
                                ? 'bg-sky-600 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {isCurrentBowler ? 'LIVE' : 'BOWL'}
                          </button>
                        )}
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {/* Editable Team & Match Info */}
          {drawer === 'teams' && (
            <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-slate-400">{t.battingTeam}</label>
                  <input
                    type="text"
                    value={cricket.battingTeam}
                    onChange={(e) => onCricketUpdate({ battingTeam: e.target.value })}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Code</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={cricket.battingShort}
                    onChange={(e) =>
                      onCricketUpdate({ battingShort: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-tabular text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-slate-400">{t.bowlingTeam}</label>
                  <input
                    type="text"
                    value={cricket.bowlingTeam}
                    onChange={(e) => onCricketUpdate({ bowlingTeam: e.target.value })}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Code</label>
                  <input
                    type="text"
                    maxLength={4}
                    value={cricket.bowlingShort}
                    onChange={(e) =>
                      onCricketUpdate({ bowlingShort: e.target.value.toUpperCase() })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-tabular text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-slate-400">{t.maxOvers}</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={cricket.maxOvers}
                    onChange={(e) =>
                      onCricketUpdate({ maxOvers: Math.max(1, Number(e.target.value)) })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">{t.target}</label>
                  <input
                    type="number"
                    placeholder="—"
                    value={cricket.target ?? ''}
                    onChange={(e) =>
                      onCricketUpdate({ target: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-slate-400">{t.striker}</label>
                  <input
                    type="text"
                    value={striker?.name || ''}
                    onChange={(e) => updateBatterName(cricket.strikerIndex, e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">{t.nonStriker}</label>
                  <input
                    type="text"
                    value={nonStriker?.name || ''}
                    onChange={(e) => updateBatterName(cricket.nonStrikerIndex, e.target.value)}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                  />
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCricketSecondInnings}
                  className="flex-1 rounded bg-sky-700 px-3 py-1.5 font-semibold text-white hover:bg-sky-600"
                >
                  {t.nextInnings}
                </button>
                <button
                  type="button"
                  onClick={onCricketReset}
                  className="rounded border border-red-800/70 bg-red-950/50 px-3 py-1.5 font-semibold text-red-300 hover:bg-red-900/60"
                >
                  {t.resetMatch}
                </button>
              </div>
            </div>
          )}

          {/* Live Batting List & Bowling List */}
          <div className="space-y-3 border-t border-slate-800 pt-3">
            {/* Batting List */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-sky-300">
                <span>
                  {language === 'bn' ? 'ব্যাটিং তালিকা' : 'Batting List'} ({cricket.battingShort})
                </span>
                <span className="font-mono-tabular text-slate-400">
                  Ext: {cricket.wides + cricket.noBalls + cricket.byes} (Wd {cricket.wides} · Nb{' '}
                  {cricket.noBalls} · B {cricket.byes})
                </span>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/60">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] text-slate-400">
                      <th className="px-2 py-1.5 font-medium">
                        {language === 'bn' ? 'ব্যাটার' : 'Batter'}
                      </th>
                      <th className="px-1 py-1.5 text-right font-medium">R</th>
                      <th className="px-1 py-1.5 text-right font-medium">B</th>
                      <th className="px-1 py-1.5 text-right font-medium">4s</th>
                      <th className="px-1 py-1.5 text-right font-medium">6s</th>
                      <th className="px-2 py-1.5 text-right font-medium">SR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {cricket.batsmen.map((bat, idx) => {
                      const isStrikerRow = idx === cricket.strikerIndex;
                      const isNonStrikerRow = idx === cricket.nonStrikerIndex;
                      const sr = bat.balls > 0 ? ((bat.runs / bat.balls) * 100).toFixed(1) : '0.0';
                      return (
                        <tr
                          key={bat.id}
                          className={
                            isStrikerRow
                              ? 'bg-amber-500/10 text-amber-200'
                              : isNonStrikerRow
                              ? 'bg-slate-800/40 text-slate-100'
                              : bat.isOut
                              ? 'text-slate-500'
                              : 'text-slate-300'
                          }
                        >
                          <td className="px-2 py-1.5">
                            <div className="font-medium truncate max-w-[130px]">
                              {isStrikerRow ? '▸ ' : ''}
                              {bat.name}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate max-w-[130px]">
                              {bat.isOut
                                ? bat.dismissal || (language === 'bn' ? 'আউট' : 'Out')
                                : isStrikerRow || isNonStrikerRow
                                ? language === 'bn'
                                  ? 'অপরাজিত'
                                  : 'Not out'
                                : language === 'bn'
                                ? 'ব্যাটিং করেননি'
                                : 'Yet to bat'}
                            </div>
                          </td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular font-bold text-slate-100">
                            {bat.runs}
                          </td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular">{bat.balls}</td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular">{bat.fours}</td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular">{bat.sixes}</td>
                          <td className="px-2 py-1.5 text-right font-mono-tabular text-sky-400">
                            {sr}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bowling List */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-sky-300">
                {language === 'bn' ? 'বোলিং তালিকা' : 'Bowling List'} ({cricket.bowlingShort})
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/60">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] text-slate-400">
                      <th className="px-2 py-1.5 font-medium">
                        {language === 'bn' ? 'বোলার' : 'Bowler'}
                      </th>
                      <th className="px-1 py-1.5 text-right font-medium">O</th>
                      <th className="px-1 py-1.5 text-right font-medium">M</th>
                      <th className="px-1 py-1.5 text-right font-medium">R</th>
                      <th className="px-1 py-1.5 text-right font-medium">W</th>
                      <th className="px-2 py-1.5 text-right font-medium">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {cricket.bowlers.map((bw, idx) => {
                      const isCurrent = idx === cricket.currentBowlerIndex;
                      const econ = bw.balls > 0 ? (bw.runs / (bw.balls / 6)).toFixed(2) : '0.00';
                      return (
                        <tr
                          key={bw.id}
                          className={
                            isCurrent ? 'bg-sky-500/10 text-sky-200' : 'text-slate-300'
                          }
                        >
                          <td className="px-2 py-1.5 font-medium truncate max-w-[130px]">
                            {bw.name}
                            {isCurrent ? ' •' : ''}
                          </td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular">
                            {formatOvers(bw.balls)}
                          </td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular">
                            {bw.maidens}
                          </td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular">{bw.runs}</td>
                          <td className="px-1 py-1.5 text-right font-mono-tabular font-bold text-amber-300">
                            {bw.wickets}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono-tabular text-sky-400">
                            {econ}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FOOTBALL MODE */}
      {sport === 'football' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 text-center">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{football.teamA}</span>
              <span className="font-mono-tabular text-sky-400">{football.half}</span>
              <span>{football.teamB}</span>
            </div>
            <div className="mt-1 font-display text-5xl font-extrabold text-white tabular-nums">
              {football.goalsA} - {football.goalsB}
            </div>
            <div className="mt-1 font-mono-tabular text-2xl font-bold text-sky-400">
              {formatTimer(football.seconds)}
            </div>
            <div className="mt-3 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onFootballToggleTimer}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                  football.timerRunning
                    ? 'bg-amber-600 hover:bg-amber-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {football.timerRunning ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {football.timerRunning ? t.pauseTimer : t.startTimer}
              </button>
              <button
                type="button"
                onClick={onFootballResetTimer}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.resetTimer}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">{t.half}</label>
              <select
                value={football.half}
                onChange={(e) => onFootballUpdate({ half: e.target.value as FootballHalf })}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100"
              >
                {HALVES.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Minute Override</label>
              <input
                type="number"
                min={0}
                max={150}
                value={Math.floor(football.seconds / 60)}
                onChange={(e) =>
                  onFootballUpdate({ seconds: Math.max(0, Number(e.target.value)) * 60 })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono-tabular text-xs text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Player name (optional)"
              value={fbPlayer}
              onChange={(e) => setFbPlayer(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="text"
              placeholder="Sub out player (optional)"
              value={subOut}
              onChange={(e) => setSubOut(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['A', 'B'] as const).map((side) => {
              const name = side === 'A' ? football.shortA : football.shortB;
              return (
                <div
                  key={side}
                  className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/50 p-2.5"
                >
                  <div className="truncate text-center text-xs font-bold text-slate-200">
                    {name}
                  </div>
                  <button
                    type="button"
                    onClick={() => onFootballGoal(side, fbPlayer)}
                    className="min-h-[40px] w-full rounded-lg bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    +1 {t.goal}
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onFootballCard(side, 'yellow', fbPlayer)}
                      className="rounded bg-yellow-500 px-1 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-yellow-400"
                    >
                      YC
                    </button>
                    <button
                      type="button"
                      onClick={() => onFootballCard(side, 'red', fbPlayer)}
                      className="rounded bg-red-600 px-1 py-1.5 text-[11px] font-bold text-white hover:bg-red-500"
                    >
                      RC
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onFootballSub(side, fbPlayer || 'Player In', subOut || 'Player Out')
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                  >
                    {t.substitution}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              type="text"
              value={football.teamA}
              onChange={(e) =>
                onFootballUpdate({
                  teamA: e.target.value,
                  shortA: e.target.value.slice(0, 3).toUpperCase(),
                })
              }
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
            />
            <input
              type="text"
              value={football.teamB}
              onChange={(e) =>
                onFootballUpdate({
                  teamB: e.target.value,
                  shortB: e.target.value.slice(0, 3).toUpperCase(),
                })
              }
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
            />
          </div>
        </div>
      )}

      {/* BADMINTON MODE */}
      {sport === 'badminton' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>
                Set {badminton.currentSetIndex + 1} / {badminton.bestOf}
              </span>
              <span>Target: {badminton.targetPoints}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-lg bg-slate-900/80 p-3">
                <div className="truncate text-xs font-medium text-slate-300">
                  {badminton.server === 'A' ? '● ' : ''}
                  {badminton.teamA}
                </div>
                <div className="mt-1 font-display text-5xl font-extrabold text-sky-400 tabular-nums">
                  {badminton.sets[badminton.currentSetIndex]?.[0] ?? 0}
                </div>
                <button
                  type="button"
                  onClick={() => onBadmintonPoint('A')}
                  className="mt-2.5 min-h-[42px] w-full rounded-lg bg-sky-600 text-xs font-bold text-white hover:bg-sky-500"
                >
                  {t.point}
                </button>
              </div>
              <div className="rounded-lg bg-slate-900/80 p-3">
                <div className="truncate text-xs font-medium text-slate-300">
                  {badminton.server === 'B' ? '● ' : ''}
                  {badminton.teamB}
                </div>
                <div className="mt-1 font-display text-5xl font-extrabold text-amber-400 tabular-nums">
                  {badminton.sets[badminton.currentSetIndex]?.[1] ?? 0}
                </div>
                <button
                  type="button"
                  onClick={() => onBadmintonPoint('B')}
                  className="mt-2.5 min-h-[42px] w-full rounded-lg bg-amber-600 text-xs font-bold text-white hover:bg-amber-500"
                >
                  {t.point}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onBadmintonUndo}
              disabled={badminton.history.length === 0}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              {t.undo}
            </button>
            <button
              type="button"
              onClick={onBadmintonSwitchServer}
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {t.switchServer}
            </button>
            <button
              type="button"
              onClick={onBadmintonNextSet}
              className="flex-1 rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-600"
            >
              {t.newSet}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <input
              type="text"
              value={badminton.teamA}
              onChange={(e) => onBadmintonUpdate({ teamA: e.target.value })}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
            />
            <input
              type="text"
              value={badminton.teamB}
              onChange={(e) => onBadmintonUpdate({ teamB: e.target.value })}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
            />
          </div>

          <button
            type="button"
            onClick={onBadmintonReset}
            className="w-full rounded-lg border border-red-900/60 bg-red-950/40 py-2 text-xs font-medium text-red-300 hover:bg-red-900/60"
          >
            {t.resetMatch}
          </button>
        </div>
      )}
    </div>
  );
};
