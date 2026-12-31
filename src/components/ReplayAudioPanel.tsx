import React, { useState } from 'react';
import { Mic, MicOff, Rewind, Square, Volume2, VolumeX, Wifi } from 'lucide-react';
import { BroadcastSettings, CameraSlotInfo, Language } from '../types/broadcast';
import { TRANSLATIONS } from '../lib/i18n';
import { BroadcastSfxKind } from '../lib/soundFx';
import { IceTestResult, testIceConnectivity } from '../lib/peerStudio';

interface ReplayAudioPanelProps {
  language: Language;
  settings: BroadcastSettings;
  slots: CameraSlotInfo[];
  replayReady: boolean;
  replayActive: boolean;
  onTriggerReplay: () => void;
  onStopReplay: () => void;
  onSettingsChange: (patch: Partial<BroadcastSettings>) => void;
  onToggleMic: () => void;
  onSlotAudioChange: (slot: number, patch: { muted?: boolean; volume?: number }) => void;
  onPlaySfx: (kind: BroadcastSfxKind) => void;
}

export const ReplayAudioPanel: React.FC<ReplayAudioPanelProps> = ({
  language,
  settings,
  slots,
  replayReady,
  replayActive,
  onTriggerReplay,
  onStopReplay,
  onSettingsChange,
  onToggleMic,
  onSlotAudioChange,
  onPlaySfx,
}) => {
  const t = TRANSLATIONS[language];
  const [testingIce, setTestingIce] = useState(false);
  const [iceResult, setIceResult] = useState<IceTestResult | null>(null);

  const handleTestIce = async () => {
    setTestingIce(true);
    setIceResult(null);
    const res = await testIceConnectivity(settings.customPeerHost, settings.customPeerPort, {
      url: settings.turnUrl,
      username: settings.turnUsername,
      credential: settings.turnCredential,
    });
    setIceResult(res);
    setTestingIce(false);
  };

  const connectedSlots = slots.filter((s) => s.connected);

  const formatReplayLen = (sec: number) =>
    sec >= 60
      ? language === 'bn'
        ? `${sec / 60} মিঃ`
        : `${sec / 60}m`
      : language === 'bn'
      ? `${sec} সেঃ`
      : `${sec}s`;

  return (
    <div className="space-y-5">
      {/* Instant Replay (Normal 1x Speed, 5s to 5m) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200">
            {language === 'bn' ? 'তাৎক্ষণিক ভিডিও রিপ্লে (1x)' : 'Instant Video Replay (1x)'}
          </h3>
          <span
            className={`text-[11px] font-medium ${
              replayActive
                ? 'text-amber-400'
                : replayReady
                ? 'text-emerald-400'
                : 'text-slate-400'
            }`}
          >
            {replayActive
              ? language === 'bn'
                ? `চলছে · শেষ ${formatReplayLen(settings.replayDurationSec)}`
                : `PLAYING · LAST ${formatReplayLen(settings.replayDurationSec)}`
              : replayReady
              ? t.replayReady
              : t.replayBuffering}
          </span>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] text-slate-400">
            {language === 'bn'
              ? 'শেষ কত সময়ের রিপ্লে দেখাবে (নরমাল গতি)'
              : 'Replay Last Duration (Normal Speed)'}
          </label>
          <div className="grid grid-cols-4 gap-1.5">
            {([5, 10, 15, 20, 30, 60, 120, 300] as const).map((sec) => {
              const active = settings.replayDurationSec === sec;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onSettingsChange({ replayDurationSec: sec, replaySpeed: 1 })}
                  className={`rounded-lg border py-2 font-mono-tabular text-xs font-bold transition-colors ${
                    active
                      ? 'border-amber-500 bg-amber-500/20 text-amber-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {formatReplayLen(sec)}
                </button>
              );
            })}
          </div>
        </div>

        {replayActive ? (
          <button
            type="button"
            onClick={onStopReplay}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-red-600 text-sm font-bold text-white transition-colors hover:bg-red-500"
          >
            <Square className="h-4 w-4 fill-current" />
            {t.stopReplay}
          </button>
        ) : (
          <button
            type="button"
            onClick={onTriggerReplay}
            disabled={!replayReady}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 text-sm font-bold text-white transition-colors hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Rewind className="h-4 w-4" />
            {language === 'bn'
              ? `রিপ্লে দেখান (শেষ ${formatReplayLen(settings.replayDurationSec)})`
              : `${t.replay} (Last ${formatReplayLen(settings.replayDurationSec)})`}
          </button>
        )}
      </div>

      {/* Audio Mixer */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <h3 className="text-xs font-semibold text-slate-200">{t.audioSettings}</h3>

        <button
          type="button"
          onClick={onToggleMic}
          className={`flex min-h-[42px] w-full items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
            settings.micEnabled
              ? 'border-emerald-500/60 bg-emerald-950/30 text-emerald-300'
              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {settings.micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            {t.studioMic}
          </span>
          <span>{settings.micEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>Mic Gain</span>
            <span className="font-mono-tabular">{Math.round(settings.micVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.05}
            value={settings.micVolume}
            onChange={(e) => onSettingsChange({ micVolume: Number(e.target.value) })}
            className="w-full accent-sky-500"
          />
        </div>

        <button
          type="button"
          onClick={() => onSettingsChange({ masterMuted: !settings.masterMuted })}
          className="flex min-h-[40px] w-full items-center justify-between rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
        >
          <span className="inline-flex items-center gap-2">
            {settings.masterMuted ? (
              <VolumeX className="h-4 w-4 text-slate-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-sky-400" />
            )}
            {t.masterMute}
          </span>
          <span>{settings.masterMuted ? 'Muted' : 'Active'}</span>
        </button>

        {/* Per-Camera Audio Mixer */}
        {connectedSlots.length > 0 && (
          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/40 p-2.5">
            <div className="text-[11px] font-semibold text-slate-300">
              {language === 'bn' ? 'ক্যামেরা অডিও মিক্সার' : 'Per-Camera Audio Mixer'}
            </div>
            {connectedSlots.map((slot) => {
              const vol = slot.volume ?? 0.8;
              return (
                <div key={slot.slot} className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onSlotAudioChange(slot.slot, { muted: !slot.muted })}
                    className={`rounded border p-1 ${
                      slot.muted
                        ? 'border-slate-700 bg-slate-900 text-slate-500'
                        : 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                    }`}
                    aria-label={`Toggle audio CAM ${slot.slot}`}
                  >
                    {slot.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <span className="w-20 truncate font-medium text-slate-200">
                    CAM {String(slot.slot).padStart(2, '0')}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={slot.muted ? 0 : vol}
                    onChange={(e) =>
                      onSlotAudioChange(slot.slot, {
                        volume: Number(e.target.value),
                        muted: Number(e.target.value) === 0,
                      })
                    }
                    className="flex-1 accent-emerald-500"
                  />
                  <span className="w-8 text-right font-mono-tabular text-slate-400">
                    {slot.muted ? '0%' : `${Math.round(vol * 100)}%`}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* 1-Tap Broadcast Sound Effects (SFX) */}
        <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/40 p-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-amber-300">
              {language === 'bn' ? 'সাউন্ড ইফেক্টস (SFX)' : 'Broadcast Sound FX'}
            </span>
            <span className="font-mono-tabular text-slate-400">
              {Math.round((settings.sfxVolume ?? 0.7) * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume ?? 0.7}
            onChange={(e) => onSettingsChange({ sfxVolume: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'four', en: '4 Chime', bn: 'চার' },
                { id: 'six', en: '6 Fanfare', bn: 'ছক্কা' },
                { id: 'wicket', en: 'Wicket Horn', bn: 'উইকেট' },
                { id: 'cheer', en: 'Crowd Cheer', bn: 'চিয়ার' },
                { id: 'whistle', en: 'Whistle', bn: 'হুইসেল' },
              ] as const
            ).map((fx) => (
              <button
                key={fx.id}
                type="button"
                onClick={() => onPlaySfx(fx.id)}
                className="min-h-[34px] rounded-md border border-amber-500/35 bg-amber-950/30 px-2 py-1 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-900/40 active:scale-95"
              >
                {language === 'bn' ? fx.bn : fx.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Canvas Output Settings */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <h3 className="text-xs font-semibold text-slate-200">{t.streamSettings}</h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">FPS</label>
            <select
              value={settings.fps}
              onChange={(e) =>
                onSettingsChange({ fps: Number(e.target.value) as 30 | 60 })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono-tabular text-xs text-slate-100"
            >
              <option value={30}>30 FPS</option>
              <option value={60}>60 FPS</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">Transition</label>
            <select
              value={settings.transitionStyle}
              onChange={(e) =>
                onSettingsChange({
                  transitionStyle: e.target.value as 'cut' | 'fade' | 'wipe',
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100"
            >
              <option value="cut">{t.cut}</option>
              <option value="fade">{t.fade}</option>
              <option value="wipe">{language === 'bn' ? 'ওয়াইপ (TV)' : 'TV Wipe'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Free Bandwidth Saver (Eco Mode) */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-emerald-300">
          <span>
            {language === 'bn'
              ? 'ইকো মোড (কম ইন্টারনেট / ডেটা সেভ)'
              : 'Eco Mode (Save Bandwidth)'}
          </span>
          <input
            type="checkbox"
            checked={settings.ecoMode}
            onChange={(e) => onSettingsChange({ ecoMode: e.target.checked })}
            className="h-4 w-4 accent-emerald-500"
          />
        </label>
        <p className="text-[11px] leading-relaxed text-slate-400">
          {language === 'bn'
            ? 'যে ক্যামেরা লাইভে নেই, সেটি অটোমেটিক কম বিটরেটে বা পজ হয়ে থাকবে — ফলে ল্যাপটপ ও ইন্টারনেটে ৮৫%+ চাপ কমবে।'
            : 'Automatically throttles or pauses off-air mobile cameras so only the live ON AIR feed uses full bandwidth.'}
        </p>

        {settings.ecoMode && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSettingsChange({ ecoStrategy: 'throttle' })}
              className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors ${
                settings.ecoStrategy === 'throttle'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              {language === 'bn' ? 'স্লো প্রিভিউ (2 fps)' : 'Low Preview (2 fps)'}
            </button>
            <button
              type="button"
              onClick={() => onSettingsChange({ ecoStrategy: 'pause' })}
              className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors ${
                settings.ecoStrategy === 'pause'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              {language === 'bn' ? 'সম্পূর্ণ পজ (০ ডেটা)' : 'Pause Video (0 Data)'}
            </button>
          </div>
        )}
      </div>

      {/* Optional Offline Local Signaling Server */}
      <div className="space-y-2 border-t border-slate-800 pt-4">
        <div className="text-xs font-semibold text-slate-300">
          {language === 'bn'
            ? 'লোকাল Wi-Fi সিগন্যালিং (ঐচ্ছিক, ফ্রি)'
            : 'Local Wi-Fi PeerServer (Optional)'}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            placeholder="e.g. 192.168.1.10"
            value={settings.customPeerHost}
            onChange={(e) => onSettingsChange({ customPeerHost: e.target.value })}
            className="col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-100 placeholder:text-slate-600"
          />
          <input
            type="number"
            placeholder="9000"
            value={settings.customPeerPort}
            onChange={(e) =>
              onSettingsChange({ customPeerPort: Number(e.target.value) || 9000 })
            }
            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-tabular text-[11px] text-slate-100"
          />
        </div>
        <p className="text-[10px] leading-relaxed text-slate-500">
          {language === 'bn'
            ? 'খালি রাখলে ফ্রি অনলাইন PeerJS ব্যবহার হবে। সম্পূর্ণ ইন্টারনেট ছাড়া মাঠের রাউটারে চালাতে চাইলে ল্যাপটপে `npx peerjs --port 9000` চালিয়ে IP দিন।'
            : 'Leave empty to use free PeerJS cloud signaling. For zero-internet field Wi-Fi, run `npx peerjs --port 9000` on your laptop and enter its LAN IP.'}
        </p>
      </div>

      {/* Optional Custom TURN Relay (Free Open Relay is Active by Default) */}
      <div className="space-y-2 border-t border-slate-800 pt-4">
        <div className="text-xs font-semibold text-slate-300">
          {language === 'bn'
            ? 'মোবাইল ডেটা TURN রিলে (ফ্রি Open Relay চালু আছে)'
            : 'Mobile Data TURN Relay (Open Relay Active)'}
        </div>
        <input
          type="text"
          placeholder="turn:global.relay.metered.ca:443"
          value={settings.turnUrl}
          onChange={(e) => onSettingsChange({ turnUrl: e.target.value })}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-100 placeholder:text-slate-600"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Username"
            value={settings.turnUsername}
            onChange={(e) => onSettingsChange({ turnUsername: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-100 placeholder:text-slate-600"
          />
          <input
            type="password"
            placeholder="Credential"
            value={settings.turnCredential}
            onChange={(e) => onSettingsChange({ turnCredential: e.target.value })}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-100 placeholder:text-slate-600"
          />
        </div>
        <button
          type="button"
          onClick={handleTestIce}
          disabled={testingIce}
          className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/35 px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-900/40 disabled:opacity-50"
        >
          <Wifi className="h-3.5 w-3.5" />
          {testingIce
            ? language === 'bn'
              ? 'কানেকশন চেক হচ্ছে...'
              : 'Testing STUN/TURN...'
            : language === 'bn'
            ? 'টসের আগে কানেকশন টেস্ট করুন'
            : 'Test STUN/TURN Connection'}
        </button>
        {iceResult && (
          <div
            className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium ${
              iceResult.turnOk
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                : iceResult.stunOk
                ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                : 'border-red-500/40 bg-red-950/40 text-red-200'
            }`}
          >
            {iceResult.summary} ({iceResult.candidateCount} ICE)
          </div>
        )}
        <p className="text-[10px] leading-relaxed text-slate-500">
          {language === 'bn'
            ? 'কোনো API Key ছাড়াই ফ্রি Metered Open Relay (UDP/TCP/TLS 80 & 443) আগে থেকেই চালু আছে। নিজস্ব Metered একাউন্টের তথ্য দিলে সেটি আগে ব্যবহার হবে এবং QR কোডে অটো যুক্ত হবে।'
            : 'Free Metered Open Relay (UDP, TCP & TLS on ports 80/443) is already active with no API keys required. Optionally add your own Metered relay credentials above.'}
        </p>
      </div>
    </div>
  );
};
