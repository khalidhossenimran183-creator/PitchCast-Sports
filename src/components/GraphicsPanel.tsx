import React, { useState } from 'react';
import { Download, ImagePlus, Plus, Trash2 } from 'lucide-react';
import {
  BroadcastSettings,
  Language,
  OverlayMode,
  TournamentFixture,
} from '../types/broadcast';
import { calculatePointsTable } from '../lib/defaultState';
import { TRANSLATIONS } from '../lib/i18n';

interface GraphicsPanelProps {
  language: Language;
  overlay: OverlayMode;
  settings: BroadcastSettings;
  fixtures: TournamentFixture[];
  onOverlayChange: (overlay: OverlayMode) => void;
  onSettingsChange: (patch: Partial<BroadcastSettings>) => void;
  onFixturesChange: (fixtures: TournamentFixture[]) => void;
  onExportScorecard: () => void;
}

export const GraphicsPanel: React.FC<GraphicsPanelProps> = ({
  language,
  overlay,
  settings,
  fixtures,
  onOverlayChange,
  onSettingsChange,
  onFixturesChange,
  onExportScorecard,
}) => {
  const t = TRANSLATIONS[language];
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [runsA, setRunsA] = useState(0);
  const [oversA, setOversA] = useState(20);
  const [runsB, setRunsB] = useState(0);
  const [oversB, setOversB] = useState(20);

  const pointsRows = calculatePointsTable(fixtures);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onSettingsChange({ sponsorLogoDataUrl: reader.result, showSponsor: true });
      }
    };
    reader.readAsDataURL(file);
  };

  const sanitizeOvers = (raw: number): number => {
    const safe = Number.isFinite(raw) ? Math.max(0, Math.min(50, raw)) : 0;
    const whole = Math.floor(safe);
    const balls = Math.max(0, Math.min(5, Math.round((safe - whole) * 10)));
    return Number(`${whole}.${balls}`);
  };

  const handleAddFixture = () => {
    if (!teamA.trim() || !teamB.trim()) return;
    const cleanRunsA = Math.max(0, Math.round(Number.isFinite(runsA) ? runsA : 0));
    const cleanRunsB = Math.max(0, Math.round(Number.isFinite(runsB) ? runsB : 0));
    const cleanOversA = sanitizeOvers(oversA);
    const cleanOversB = sanitizeOvers(oversB);
    const next: TournamentFixture = {
      id: `fx-${Date.now()}`,
      teamA: teamA.trim(),
      teamB: teamB.trim(),
      runsA: cleanRunsA,
      oversA: cleanOversA,
      runsB: cleanRunsB,
      oversB: cleanOversB,
      status: cleanRunsA > 0 || cleanRunsB > 0 ? 'completed' : 'upcoming',
      dateLabel: `Match ${fixtures.length + 1}`,
    };
    onFixturesChange([...fixtures, next]);
    setTeamA('');
    setTeamB('');
    setRunsA(0);
    setRunsB(0);
  };

  const overlayButtons: Array<{ mode: OverlayMode; label: string }> = [
    { mode: 'none', label: t.overlayNone },
    { mode: 'batting', label: t.battingCard },
    { mode: 'summary', label: t.matchSummary },
    { mode: 'playingXI', label: t.playingXI },
    { mode: 'pointsTable', label: t.pointsTable },
    { mode: 'fow', label: language === 'bn' ? 'উইকেট পতন ও পার্টনারশিপ' : "FOW & P'ship" },
    { mode: 'potm', label: language === 'bn' ? 'ম্যান অব দ্য ম্যাচ' : 'POTM Spotlight' },
    { mode: 'slate', label: language === 'bn' ? 'কাউন্টডাউন / বিরতি স্ক্রিন' : 'Break / Countdown' },
  ];

  return (
    <div className="space-y-5">
      {/* Full-Screen Overlay Toggles */}
      <div className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-300">{t.overlayCards}</h3>
        <div className="grid grid-cols-2 gap-2">
          {overlayButtons.map((btn) => {
            const active = overlay === btn.mode;
            return (
              <button
                key={btn.mode}
                type="button"
                onClick={() => onOverlayChange(active && btn.mode !== 'none' ? 'none' : btn.mode)}
                className={`min-h-[38px] rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                  btn.mode === 'none' || btn.mode === 'slate' ? 'col-span-2' : ''
                } ${
                  active
                    ? 'border-sky-500 bg-sky-600/20 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* 1-Click Social PNG Scorecard Export */}
        <button
          type="button"
          onClick={onExportScorecard}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-950/40 px-3 py-2 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-900/50"
        >
          <Download className="h-4 w-4" />
          {language === 'bn'
            ? 'স্কোরকার্ড ইমেজ ডাউনলোড/শেয়ার (PNG)'
            : 'Export / Share Scorecard PNG'}
        </button>
      </div>

      {/* Countdown Slate, Toss, POTM & Scrolling News Ticker */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <h3 className="text-xs font-semibold text-slate-300">
          {language === 'bn' ? 'বিরতি স্ক্রিন, টস ও স্ক্রলিং নিউজ' : 'Slate, Toss, POTM & Ticker'}
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSettingsChange({
                slateTitle: language === 'bn' ? 'ম্যাচ শুরু হচ্ছে' : 'MATCH STARTS IN',
                slateSubtitle: settings.venue || 'Live Coverage',
                countdownTargetMs: Date.now() + 5 * 60 * 1000,
              });
              onOverlayChange('slate');
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-sky-300 hover:bg-slate-800"
          >
            {language === 'bn' ? '৫ মিঃ কাউন্টডাউন' : '5m Countdown'}
          </button>
          <button
            type="button"
            onClick={() => {
              onSettingsChange({
                slateTitle: language === 'bn' ? 'ইনিংস বিরতি' : 'INNINGS BREAK',
                slateSubtitle:
                  language === 'bn' ? '২য় ইনিংস শীঘ্রই শুরু হবে' : '2nd innings begins shortly',
                countdownTargetMs: Date.now() + 10 * 60 * 1000,
              });
              onOverlayChange('slate');
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-amber-300 hover:bg-slate-800"
          >
            {language === 'bn' ? 'ইনিংস বিরতি' : 'Innings Break'}
          </button>
          <button
            type="button"
            onClick={() => {
              onSettingsChange({
                slateTitle: language === 'bn' ? 'বৃষ্টির কারণে খেলা বন্ধ' : 'RAIN DELAY',
                slateSubtitle:
                  language === 'bn' ? 'মাঠের আপডেটের জন্য সাথে থাকুন' : 'Stay tuned for live updates',
                countdownTargetMs: null,
              });
              onOverlayChange('slate');
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
          >
            {language === 'bn' ? 'বৃষ্টি / বিরতি' : 'Rain Delay'}
          </button>
          <button
            type="button"
            onClick={() => onSettingsChange({ countdownTargetMs: null })}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-[11px] font-medium text-slate-400 hover:bg-slate-800"
          >
            {language === 'bn' ? 'টাইমার বন্ধ' : 'Clear Timer'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              {language === 'bn' ? 'টস তথ্য' : 'Toss Info'}
            </label>
            <input
              type="text"
              placeholder={language === 'bn' ? 'ঢাকা টসে জিতে ব্যাটিং' : 'e.g. Dhaka won toss'}
              value={settings.tossText}
              onChange={(e) => onSettingsChange({ tossText: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">
              {language === 'bn' ? 'POTM (খালি=অটো)' : 'POTM (blank=auto)'}
            </label>
            <input
              type="text"
              placeholder={language === 'bn' ? 'অটো সিলেক্ট' : 'Auto top player'}
              value={settings.potmName}
              onChange={(e) => onSettingsChange({ potmName: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-600"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between text-xs text-slate-200">
          <span>
            {language === 'bn' ? 'নিচে স্ক্রলিং নিউজ টিকার দেখান' : 'Show Scrolling Ticker Bar'}
          </span>
          <input
            type="checkbox"
            checked={settings.showTicker}
            onChange={(e) => onSettingsChange({ showTicker: e.target.checked })}
            className="h-4 w-4 accent-sky-500"
          />
        </label>
        {settings.showTicker && (
          <input
            type="text"
            value={settings.tickerText}
            onChange={(e) => onSettingsChange({ tickerText: e.target.value })}
            placeholder={
              language === 'bn'
                ? 'টিকারের লেখা লিখুন...'
                : 'Scrolling broadcast news / sponsor message...'
            }
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
          />
        )}
      </div>

      {/* Scoreboard & Sponsor Toggles */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <label className="flex cursor-pointer items-center justify-between text-xs text-slate-200">
          <span>{t.showScoreboard}</span>
          <input
            type="checkbox"
            checked={settings.showScoreboard}
            onChange={(e) => onSettingsChange({ showScoreboard: e.target.checked })}
            className="h-4 w-4 accent-sky-500"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between text-xs text-slate-200">
          <span>{t.showSponsor}</span>
          <input
            type="checkbox"
            checked={settings.showSponsor}
            onChange={(e) => onSettingsChange({ showSponsor: e.target.checked })}
            className="h-4 w-4 accent-sky-500"
          />
        </label>

        <div className="space-y-1.5">
          <label className="block text-[11px] text-slate-400">{t.sponsorText}</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={settings.sponsorText}
              onChange={(e) => onSettingsChange({ sponsorText: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0">
              <ImagePlus className="h-3.5 w-3.5" />
              {t.uploadLogo}
              <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            </label>
          </div>
          {settings.sponsorLogoDataUrl && (
            <div className="flex items-center justify-between pt-1">
              <img
                src={settings.sponsorLogoDataUrl}
                alt="Sponsor logo preview"
                className="h-7 w-7 rounded object-contain bg-slate-900 p-0.5"
              />
              <button
                type="button"
                onClick={() => onSettingsChange({ sponsorLogoDataUrl: null })}
                className="text-xs text-red-400 hover:text-red-300"
              >
                {t.removeLogo}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">{t.matchTitle}</label>
            <input
              type="text"
              value={settings.matchTitle}
              onChange={(e) => onSettingsChange({ matchTitle: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">{t.venue}</label>
            <input
              type="text"
              value={settings.venue}
              onChange={(e) => onSettingsChange({ venue: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Auto-Calculated Points Table & Fixtures */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <h3 className="text-xs font-semibold text-slate-300">{t.fixturesTitle}</h3>

        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/60">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400">
                <th className="px-2.5 py-2 font-medium">Team</th>
                <th className="px-1.5 py-2 text-right font-medium">M</th>
                <th className="px-1.5 py-2 text-right font-medium">W</th>
                <th className="px-1.5 py-2 text-right font-medium">Pts</th>
                <th className="px-2.5 py-2 text-right font-medium">NRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {pointsRows.map((row) => (
                <tr key={row.team} className="text-slate-200">
                  <td className="px-2.5 py-1.5 font-medium truncate max-w-[120px]">{row.team}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono-tabular">{row.matches}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono-tabular text-emerald-400">{row.won}</td>
                  <td className="px-1.5 py-1.5 text-right font-mono-tabular font-bold text-amber-300">{row.points}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono-tabular text-sky-400">
                    {row.nrr >= 0 ? '+' : ''}
                    {row.nrr.toFixed(3)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Match Result Form */}
        <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/40 p-2.5 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              placeholder="Team A"
              value={teamA}
              onChange={(e) => setTeamA(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            />
            <input
              type="text"
              placeholder="Team B"
              value={teamB}
              onChange={(e) => setTeamB(e.target.value)}
              className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
            />
            <div className="flex gap-1">
              <input
                type="number"
                min={0}
                placeholder="Runs"
                value={runsA}
                onChange={(e) => setRunsA(Math.max(0, Number(e.target.value)))}
                className="w-1/2 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-mono-tabular text-slate-100"
              />
              <input
                type="number"
                min={0}
                max={50}
                step="0.1"
                placeholder="Ov"
                value={oversA}
                onChange={(e) => setOversA(Math.max(0, Number(e.target.value)))}
                className="w-1/2 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-mono-tabular text-slate-100"
              />
            </div>
            <div className="flex gap-1">
              <input
                type="number"
                min={0}
                placeholder="Runs"
                value={runsB}
                onChange={(e) => setRunsB(Math.max(0, Number(e.target.value)))}
                className="w-1/2 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-mono-tabular text-slate-100"
              />
              <input
                type="number"
                min={0}
                max={50}
                step="0.1"
                placeholder="Ov"
                value={oversB}
                onChange={(e) => setOversB(Math.max(0, Number(e.target.value)))}
                className="w-1/2 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 font-mono-tabular text-slate-100"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddFixture}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded bg-sky-600 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.addFixture}
          </button>
        </div>

        {/* Fixture list with delete */}
        <div className="max-h-36 space-y-1.5 overflow-y-auto">
          {fixtures.map((fx) => (
            <div
              key={fx.id}
              className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-[11px]"
            >
              <div className="min-w-0 truncate text-slate-300">
                <strong className="text-slate-100">{fx.teamA}</strong>{' '}
                {fx.status === 'completed' ? `${fx.runsA} vs ${fx.runsB}` : 'vs'}{' '}
                <strong className="text-slate-100">{fx.teamB}</strong>
              </div>
              <button
                type="button"
                onClick={() => onFixturesChange(fixtures.filter((x) => x.id !== fx.id))}
                className="shrink-0 text-slate-500 hover:text-red-400"
                aria-label="Delete fixture"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
