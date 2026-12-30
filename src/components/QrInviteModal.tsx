import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, Lock, RefreshCw, Unlock, X } from 'lucide-react';
import { CameraSlotInfo, Language, TurnServerConfig } from '../types/broadcast';
import { TRANSLATIONS } from '../lib/i18n';
import { buildTurnQuery } from '../lib/peerStudio';

interface QrInviteModalProps {
  mode: 'camera' | 'scorer';
  studioPeerId: string;
  peerReady: boolean;
  slots: CameraSlotInfo[];
  language: Language;
  customPeerHost?: string;
  customPeerPort?: number;
  turnConfig?: TurnServerConfig;
  scorerToken?: string;
  scorerConnected?: boolean;
  onResetScorer?: () => void;
  onClose: () => void;
  onRegenerateId: () => void;
}

export const QrInviteModal: React.FC<QrInviteModalProps> = ({
  mode,
  studioPeerId,
  peerReady,
  slots,
  language,
  customPeerHost,
  customPeerPort,
  turnConfig,
  scorerToken,
  scorerConnected,
  onResetScorer,
  onClose,
  onRegenerateId,
}) => {
  const t = TRANSLATIONS[language];
  const [selectedSlot, setSelectedSlot] = useState<number>(() => {
    const firstEmpty = slots.find((s) => s.sourceType === 'empty');
    return firstEmpty ? firstEmpty.slot : 1;
  });
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const extraPeerQuery =
    customPeerHost && customPeerHost.trim()
      ? `&peerHost=${encodeURIComponent(customPeerHost.trim())}&peerPort=${customPeerPort || 9000}`
      : buildTurnQuery(turnConfig);
  const scorerKeyQuery =
    mode === 'scorer' && scorerToken ? `&key=${encodeURIComponent(scorerToken)}` : '';
  const targetUrl =
    mode === 'camera'
      ? `${origin}/cam?host=${encodeURIComponent(studioPeerId)}&slot=${selectedSlot}${extraPeerQuery}`
      : `${origin}/score?host=${encodeURIComponent(studioPeerId)}${scorerKeyQuery}${extraPeerQuery}`;

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#090E17',
        light: '#F8FAFC',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [targetUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback hidden textarea copy
      const el = document.createElement('textarea');
      el.value = targetUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'camera' ? t.qrModalCamTitle : t.qrModalScoreTitle}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700/80 bg-[#0D131D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <h2 className="font-display text-2xl font-bold tracking-wide text-slate-100">
            {mode === 'camera' ? t.qrModalCamTitle : t.qrModalScoreTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <p className="text-sm leading-relaxed text-slate-300">
            {mode === 'camera' ? t.qrModalCamDesc : t.qrModalScoreDesc}
          </p>

          {mode === 'camera' && (
            <div className="space-y-2">
              <label
                htmlFor="cam-slot-select"
                className="block text-xs font-medium text-slate-400"
              >
                {t.selectSlot}
              </label>
              <select
                id="cam-slot-select"
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
              >
                {slots.map((s) => (
                  <option key={s.slot} value={s.slot}>
                    CAM {String(s.slot).padStart(2, '0')} — {s.label}{' '}
                    {s.connected ? `(${t.connected})` : `(${t.emptySlotHint})`}
                  </option>
                ))}
              </select>
            </div>
          )}

          {mode === 'scorer' && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                scorerConnected
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-slate-700 bg-slate-900/70 text-slate-300'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-medium">
                {scorerConnected ? (
                  <>
                    <Lock className="h-3.5 w-3.5 text-emerald-400" />
                    {language === 'bn'
                      ? '১টি ডিভাইস যুক্ত · লকড (অন্য কেউ নিতে পারবে না)'
                      : '1 device connected · Locked'}
                  </>
                ) : (
                  <>
                    <Unlock className="h-3.5 w-3.5 text-sky-400" />
                    {language === 'bn'
                      ? 'প্রথম ১টি ফোনই শুধু স্কোর কন্ট্রোল করতে পারবে'
                      : 'Only 1 scorer phone can connect at a time'}
                  </>
                )}
              </span>
              {onResetScorer && (
                <button
                  type="button"
                  onClick={onResetScorer}
                  className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/40 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-900/50 whitespace-nowrap"
                >
                  <RefreshCw className="h-3 w-3" />
                  {language === 'bn' ? 'আনলক ও নতুন QR' : 'Unlock & New QR'}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-5">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={mode === 'camera' ? 'Camera invite QR code' : 'Remote scorer QR code'}
                className="h-56 w-56 rounded-lg bg-slate-50 p-2"
              />
            ) : (
              <div className="flex h-56 w-56 items-center justify-center rounded-lg bg-slate-900 text-xs text-slate-400">
                Generating QR…
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
              <span>
                {t.studioPeerId}:{' '}
                <strong className="font-mono-tabular text-sky-400">
                  {studioPeerId}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span className={peerReady ? 'text-emerald-400' : 'text-amber-400'}>
                {peerReady ? 'WebRTC Ready' : 'Signaling…'}
              </span>
              <button
                type="button"
                onClick={onRegenerateId}
                className="inline-flex items-center gap-1 text-slate-300 underline-offset-4 hover:text-white hover:underline whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.regenerateId}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={targetUrl}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono-tabular text-slate-300 focus:outline-none"
                aria-label="Invite URL"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t.copied : t.copyLink}
              </button>
            </div>

            <div className="flex items-center justify-between pt-1">
              <a
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t.openPage}
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                {t.close}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
