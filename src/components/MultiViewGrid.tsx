import React, { useEffect, useRef, useState } from 'react';
import { MonitorUp, Pencil, Unplug, Video } from 'lucide-react';
import { CameraSlotInfo, Language } from '../types/broadcast';
import { TRANSLATIONS } from '../lib/i18n';

interface MultiViewSlotProps {
  info: CameraSlotInfo;
  stream: MediaStream | null;
  isLive: boolean;
  isPending: boolean;
  language: Language;
  onSelect: (slot: number) => void;
  onRename: (slot: number, label: string) => void;
  onAttachWebcam: (slot: number) => void;
  onAttachScreen: (slot: number) => void;
  onDisconnect: (slot: number) => void;
}

const MultiViewSlot: React.FC<MultiViewSlotProps> = ({
  info,
  stream,
  isLive,
  isPending,
  language,
  onSelect,
  onRename,
  onAttachWebcam,
  onAttachScreen,
  onDisconnect,
}) => {
  const t = TRANSLATIONS[language];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(info.label);

  useEffect(() => {
    setDraft(info.label);
  }, [info.label]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (stream) {
      if (el.srcObject !== stream) {
        el.srcObject = stream;
      }
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream]);

  const commitRename = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== info.label) {
      onRename(info.slot, trimmed);
    } else {
      setDraft(info.label);
    }
  };

  const hotkey = info.slot === 10 ? '0' : String(info.slot);

  // Tally border colors: Red when ON AIR, Amber when warming up for zero-glitch switch, Emerald when ready
  const borderClass = isLive
    ? 'border-red-500 shadow-[0_0_0_1px_rgba(239,68,68,0.8),0_0_18px_rgba(239,68,68,0.32)]'
    : isPending
    ? 'border-amber-400 shadow-[0_0_0_1px_rgba(251,191,36,0.8),0_0_16px_rgba(245,158,11,0.35)]'
    : info.connected
    ? 'border-emerald-500/80 hover:border-emerald-400'
    : 'border-slate-800 hover:border-slate-600';

  return (
    <div
      className={`group relative flex flex-col overflow-hidden rounded-lg border-2 bg-[#0D131D] transition-all duration-150 ${borderClass}`}
    >
      {/* Video Preview Area */}
      <button
        type="button"
        onClick={() => onSelect(info.slot)}
        className="relative aspect-video w-full overflow-hidden bg-[#06090F] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500"
        aria-label={`Switch to CAM ${info.slot} ${info.label}`}
      >
        {stream ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-b from-slate-900/40 to-slate-950/90 text-slate-600">
            <Video className="h-5 w-5 opacity-60" />
            <span className="font-mono-tabular text-[10px] tracking-wider text-slate-500">
              {t.standby}
            </span>
          </div>
        )}

        {/* Top Tally Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent px-2 py-1.5">
          <span className="font-mono-tabular text-[11px] font-bold text-white">
            CAM {String(info.slot).padStart(2, '0')}
          </span>
          <span
            className={`text-[10px] font-bold tracking-wide ${
              isLive
                ? 'rounded bg-red-600 px-1.5 py-0.5 text-white'
                : isPending
                ? 'rounded bg-amber-500 px-1.5 py-0.5 text-slate-950'
                : info.connected
                ? 'text-emerald-400'
                : 'text-slate-400'
            }`}
          >
            {isLive ? t.onAir : isPending ? (language === 'bn' ? 'প্রস্তুত হচ্ছে' : 'WARMING') : `[${hotkey}]`}
          </span>
        </div>

        {/* Bottom subtle source status */}
        {info.connected && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 py-1">
            <span className="text-[10px] font-medium text-emerald-300">
              {info.sourceType === 'peer'
                ? 'Mobile'
                : info.sourceType === 'screen'
                ? 'Screen'
                : 'Webcam'}
              {info.width > 0 ? ` · ${info.height}p` : ''}
            </span>
          </div>
        )}
      </button>

      {/* Label & Quick Source Controls */}
      <div className="flex items-center justify-between gap-1 border-t border-slate-800/80 bg-[#0B1018] px-2 py-1.5">
        {editing ? (
          <input
            type="text"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') {
                setDraft(info.label);
                setEditing(false);
              }
            }}
            className="w-full rounded bg-slate-800 px-1.5 py-0.5 text-xs text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-500"
            aria-label={t.editLabel}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-w-0 flex-1 items-center gap-1 truncate text-left text-xs font-medium text-slate-200 hover:text-white"
            title={t.editLabel}
          >
            <span className="truncate">{info.label}</span>
            <Pencil className="h-2.5 w-2.5 shrink-0 text-slate-500 opacity-0 transition-opacity group-hover:opacity-100" />
          </button>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          {info.connected ? (
            <button
              type="button"
              onClick={() => onDisconnect(info.slot)}
              className="rounded p-1 text-slate-400 transition-colors hover:bg-red-950/60 hover:text-red-400"
              title={t.disconnect}
              aria-label={t.disconnect}
            >
              <Unplug className="h-3.5 w-3.5" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onAttachWebcam(info.slot)}
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-400"
                title={t.addWebcam}
                aria-label={t.addWebcam}
              >
                <Video className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onAttachScreen(info.slot)}
                className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-sky-400"
                title={t.shareScreen}
                aria-label={t.shareScreen}
              >
                <MonitorUp className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface MultiViewGridProps {
  slots: CameraSlotInfo[];
  streams: Record<number, MediaStream | null>;
  activeSlot: number;
  pendingSlot: number | null;
  language: Language;
  ecoMode: boolean;
  onToggleEco: () => void;
  onSelect: (slot: number) => void;
  onRename: (slot: number, label: string) => void;
  onAttachWebcam: (slot: number) => void;
  onAttachScreen: (slot: number) => void;
  onDisconnect: (slot: number) => void;
}

export const MultiViewGrid: React.FC<MultiViewGridProps> = ({
  slots,
  streams,
  activeSlot,
  pendingSlot,
  language,
  ecoMode,
  onToggleEco,
  onSelect,
  onRename,
  onAttachWebcam,
  onAttachScreen,
  onDisconnect,
}) => {
  const t = TRANSLATIONS[language];

  return (
    <section aria-label={t.multiView} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
            {t.multiView}
          </h2>
          <button
            type="button"
            onClick={onToggleEco}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              ecoMode
                ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-900/50'
                : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
            }`}
          >
            {language === 'bn'
              ? ecoMode
                ? 'ইকো মোড: চালু'
                : 'ইকো মোড: বন্ধ'
              : ecoMode
              ? 'Eco Saver: ON'
              : 'Eco Saver: OFF'}
          </button>
        </div>
        <span className="text-xs text-slate-400">{t.previewHint}</span>
      </div>

      {/* Exact 2 rows x 5 columns grid on desktop */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {slots.map((info) => (
          <MultiViewSlot
            key={info.slot}
            info={info}
            stream={streams[info.slot] ?? null}
            isLive={activeSlot === info.slot}
            isPending={pendingSlot === info.slot}
            language={language}
            onSelect={onSelect}
            onRename={onRename}
            onAttachWebcam={onAttachWebcam}
            onAttachScreen={onAttachScreen}
            onDisconnect={onDisconnect}
          />
        ))}
      </div>
    </section>
  );
};
