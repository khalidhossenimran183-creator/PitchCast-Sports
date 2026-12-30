import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Radio, Square, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Language } from '../types/broadcast';
import { formatDurationHMS, TRANSLATIONS } from '../lib/i18n';

export type StreamPlatform = 'youtube' | 'facebook' | 'custom';

export interface LiveStreamConfig {
  platform: StreamPlatform;
  rtmpUrl: string;
  streamKey: string;
  relayUrl: string;
  bitrateKbps: number;
}

interface GoLiveModalProps {
  language: Language;
  isStreaming: boolean;
  streamStatus: string;
  streamError: string | null;
  streamSeconds: number;
  bytesSent: number;
  measuredKbps: number;
  config: LiveStreamConfig;
  onConfigChange: (next: LiveStreamConfig) => void;
  onStartStream: () => void;
  onStopStream: () => void;
  onClose: () => void;
}

const PLATFORM_PRESETS: Record<StreamPlatform, { label: string; rtmpUrl: string }> = {
  youtube: { label: 'YouTube Live', rtmpUrl: 'rtmp://a.rtmp.youtube.com/live2' },
  facebook: { label: 'Facebook Live', rtmpUrl: 'rtmps://live-api-s.facebook.com:443/rtmp' },
  custom: { label: 'Custom RTMP', rtmpUrl: 'rtmp://your-server.example/live' },
};

export const GoLiveModal: React.FC<GoLiveModalProps> = ({
  language,
  isStreaming,
  streamStatus,
  streamError,
  streamSeconds,
  bytesSent,
  measuredKbps,
  config,
  onConfigChange,
  onStartStream,
  onStopStream,
  onClose,
}) => {
  const t = TRANSLATIONS[language];
  const [showKey, setShowKey] = useState(false);
  const [activeTab, setActiveTab] = useState<'stream' | 'guide'>('stream');
  const [ffmpegStatus, setFfmpegStatus] = useState<{
    checked: boolean;
    available: boolean;
    message: string;
  }>({ checked: false, available: false, message: '' });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/rtmp-status')
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Static host');
        }
        return res.json();
      })
      .then((data: { ffmpegAvailable?: boolean; message?: string }) => {
        if (!cancelled) {
          setFfmpegStatus({
            checked: true,
            available: Boolean(data.ffmpegAvailable),
            message: data.message || '',
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFfmpegStatus({
            checked: true,
            available: false,
            message:
              'Static web host detected. Click "Use .exe Relay" with the desktop app, run rtmp-relay-server.js, or capture /output in OBS Studio.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handlePlatformChange = (platform: StreamPlatform) => {
    onConfigChange({
      ...config,
      platform,
      rtmpUrl: PLATFORM_PRESETS[platform].rtmpUrl,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t.goLiveTitle}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#0D131D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <Radio className={`h-5 w-5 ${isStreaming ? 'text-red-500' : 'text-sky-400'}`} />
            <h2 className="font-display text-2xl font-bold tracking-wide text-slate-100">
              {t.goLiveTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label={t.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-800 px-6 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('stream')}
            className={`border-b-2 px-4 pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'stream'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.goLive}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guide')}
            className={`border-b-2 px-4 pb-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'guide'
                ? 'border-sky-500 text-sky-400'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.deployGuide}
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          {activeTab === 'stream' ? (
            <div className="space-y-5">
              {/* Platform segmented control */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-400">{t.platform}</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['youtube', 'facebook', 'custom'] as StreamPlatform[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={isStreaming}
                      onClick={() => handlePlatformChange(p)}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50 ${
                        config.platform === p
                          ? 'border-sky-500 bg-sky-500/15 text-sky-300'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {PLATFORM_PRESETS[p].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="rtmp-url" className="block text-xs font-medium text-slate-400">
                    {t.rtmpUrl}
                  </label>
                  <input
                    id="rtmp-url"
                    type="text"
                    disabled={isStreaming}
                    value={config.rtmpUrl}
                    onChange={(e) => onConfigChange({ ...config, rtmpUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm font-mono-tabular text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="stream-key" className="block text-xs font-medium text-slate-400">
                    {t.streamKey}
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="stream-key"
                      type={showKey ? 'text' : 'password'}
                      disabled={isStreaming}
                      placeholder="xxxx-xxxx-xxxx-xxxx"
                      value={config.streamKey}
                      onChange={(e) => onConfigChange({ ...config, streamKey: e.target.value })}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2.5 pl-3 pr-10 text-sm font-mono-tabular text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2 rounded p-1.5 text-slate-400 hover:text-slate-200"
                      aria-label={showKey ? 'Hide stream key' : 'Show stream key'}
                    >
                      {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="relay-url" className="block text-xs font-medium text-slate-400">
                      {t.relayUrl}
                    </label>
                    <button
                      type="button"
                      disabled={isStreaming}
                      onClick={() =>
                        onConfigChange({ ...config, relayUrl: 'ws://127.0.0.1:8088' })
                      }
                      className="text-[11px] font-medium text-sky-400 hover:text-sky-300 disabled:opacity-50"
                    >
                      {language === 'bn' ? 'ডেস্কটপ .exe রিলে' : 'Use .exe Relay'}
                    </button>
                  </div>
                  <input
                    id="relay-url"
                    type="text"
                    disabled={isStreaming}
                    value={config.relayUrl}
                    onChange={(e) => onConfigChange({ ...config, relayUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-mono-tabular text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="stream-bitrate" className="block text-xs font-medium text-slate-400">
                    {t.quality}
                  </label>
                  <select
                    id="stream-bitrate"
                    disabled={isStreaming}
                    value={config.bitrateKbps}
                    onChange={(e) =>
                      onConfigChange({ ...config, bitrateKbps: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-60"
                  >
                    <option value={1500}>480p · Data Saver (1.5 Mbps)</option>
                    <option value={2500}>720p · 30fps (2.5 Mbps)</option>
                    <option value={4000}>1080p · 30fps (4.0 Mbps)</option>
                    <option value={6000}>1080p · 60fps (6.0 Mbps)</option>
                  </select>
                </div>
              </div>

              {/* Stream Health Readout */}
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-400">{t.streamHealth}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    {isStreaming ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    ) : null}
                    {streamStatus}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 border-t border-slate-800/80 pt-3">
                  <div>
                    <div className="text-xs text-slate-500">{t.duration}</div>
                    <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-slate-100">
                      {formatDurationHMS(streamSeconds)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">{t.bitrate}</div>
                    <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-sky-400">
                      {measuredKbps} kbps
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Data Sent</div>
                    <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-slate-200">
                      {(bytesSent / (1024 * 1024)).toFixed(2)} MB
                    </div>
                  </div>
                </div>
              </div>

              {ffmpegStatus.checked && !ffmpegStatus.available && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/35 p-3 text-xs leading-relaxed text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    {language === 'bn'
                      ? 'এই সার্ভারে FFmpeg ইনস্টল নেই। YouTube/Facebook-এ সরাসরি লাইভ করতে rtmp-relay-server.js অন্য কোনো FFmpeg সার্ভারে চালিয়ে তার wss:// লিংক দিন (বিস্তারিত Relay Setup Guide ট্যাবে)।'
                      : ffmpegStatus.message}
                  </span>
                </div>
              )}

              {ffmpegStatus.checked && ffmpegStatus.available && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-2.5 text-xs text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    {language === 'bn'
                      ? 'এই সার্ভারে FFmpeg প্রস্তুত — বিল্ট-ইন /ws/rtmp রিলে সরাসরি কাজ করবে।'
                      : 'FFmpeg detected — built-in /ws/rtmp relay is ready.'}
                  </span>
                </div>
              )}

              {streamError && (
                <div className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-950/40 p-3 text-xs leading-relaxed text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{streamError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  {t.close}
                </button>
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStream}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 whitespace-nowrap shrink-0"
                  >
                    <Square className="h-4 w-4 fill-current" />
                    {t.stopLive}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartStream}
                    disabled={!config.streamKey.trim() || !config.relayUrl.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Radio className="h-4 w-4" />
                    {t.startLive}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4 text-sm leading-relaxed text-slate-300">
              <p>
                Browsers cannot connect directly to RTMP servers (YouTube / Facebook). This project
                includes both a built-in <code className="font-mono-tabular text-sky-400">/ws/rtmp</code>{' '}
                handler in <code className="font-mono-tabular text-slate-200">server.ts</code> and a
                standalone free-tier relay script{' '}
                <code className="font-mono-tabular text-sky-400">rtmp-relay-server.js</code>.
              </p>

              <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <h3 className="font-semibold text-slate-100">1. Deploy Standalone Relay (Render / Railway / Local)</h3>
                <pre className="overflow-x-auto rounded bg-slate-900 p-3 text-xs font-mono-tabular text-sky-200">
{`# Install dependencies on a host with FFmpeg installed
npm install express ws
PORT=8080 node rtmp-relay-server.js`}
                </pre>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <h3 className="font-semibold text-slate-100">2. Connect from PitchCast Studio</h3>
                <p className="text-xs text-slate-400">
                  Paste your relay endpoint (e.g. <code className="text-sky-300">wss://your-relay.onrender.com</code>)
                  into <strong>{t.relayUrl}</strong>, select YouTube Live or Facebook Live, enter your
                  Stream Key, and click <strong>{t.startLive}</strong>.
                </p>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-4">
                <h3 className="font-semibold text-slate-100">3. No Relay Server?</h3>
                <p className="text-xs text-slate-400">
                  Use the <strong>Record</strong> button under the Main Stage to save a Full HD{' '}
                  <code>.webm</code> broadcast file locally, or open the{' '}
                  <strong>Clean Output</strong> view (<code>/output</code>) for external capture.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
