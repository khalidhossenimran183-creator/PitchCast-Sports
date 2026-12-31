import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { Language, TurnServerConfig } from '../types/broadcast';
import {
  IceTestResult,
  OPEN_RELAY_ICE_SERVERS,
  testIceConnectivity,
} from '../lib/peerStudio';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export interface TurnSettingsModalProps {
  language: Language;
  session: Session | null;
  turnSource: 'openrelay' | 'metered';
  activeIceServers: RTCIceServer[];
  customPeerHost?: string;
  customPeerPort?: number;
  turnConfig?: TurnServerConfig;
  onIceServersReady: (iceServers: RTCIceServer[], source: 'openrelay' | 'metered') => void;
  onClose: () => void;
}

export const TurnSettingsModal: React.FC<TurnSettingsModalProps> = ({
  language,
  session,
  turnSource,
  activeIceServers,
  customPeerHost,
  customPeerPort,
  turnConfig,
  onIceServersReady,
  onClose,
}) => {
  // Connection test state
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<IceTestResult | null>(null);

  // Optional custom Metered key state (encrypted server-side via Supabase)
  const [statusLoading, setStatusLoading] = useState(false);
  const [customConfigured, setCustomConfigured] = useState(false);
  const [maskedAppName, setMaskedAppName] = useState<string | null>(null);
  const [appName, setAppName] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [turnError, setTurnError] = useState<string | null>(null);
  const [turnSuccess, setTurnSuccess] = useState<string | null>(null);

  const loadTurnStatus = async (accessToken: string) => {
    setStatusLoading(true);
    try {
      const resp = await fetch('/api/settings/turn', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        configured?: boolean;
        maskedAppName?: string | null;
      };
      setCustomConfigured(Boolean(data.configured));
      setMaskedAppName(data.maskedAppName ?? null);
    } catch {
      // ignore initial status fetch error
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    if (session?.access_token) {
      void loadTurnStatus(session.access_token);
    } else {
      setCustomConfigured(false);
      setMaskedAppName(null);
    }
  }, [session?.access_token]);

  const handleTestConnection = async () => {
    setTestingConn(true);
    setTestResult(null);
    try {
      const res = await testIceConnectivity(
        customPeerHost,
        customPeerPort,
        turnConfig,
        activeIceServers
      );
      setTestResult(res);
    } finally {
      setTestingConn(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setAppName('');
    setSecretKey('');
    setTurnSuccess(null);
    setTurnError(null);
  };

  const handleSaveCustomMetered = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token) return;
    setTurnError(null);
    setTurnSuccess(null);
    setSaving(true);

    try {
      const resp = await fetch('/api/settings/turn', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          appName: appName.trim(),
          secretKey: secretKey.trim(),
        }),
      });
      const data = (await resp.json()) as {
        configured?: boolean;
        maskedAppName?: string;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to save custom Metered key.');
      }

      setCustomConfigured(Boolean(data.configured));
      setMaskedAppName(data.maskedAppName ?? null);
      // Immediately clear plaintext secret key from browser memory
      setSecretKey('');
      setAppName('');

      const credResp = await fetch('/api/turn-credentials', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store',
      });
      if (credResp.ok) {
        const credData = (await credResp.json()) as {
          iceServers?: RTCIceServer[];
          source?: 'openrelay' | 'metered';
        };
        if (Array.isArray(credData.iceServers) && credData.iceServers.length > 0) {
          onIceServersReady(credData.iceServers, credData.source || 'metered');
        }
      }

      setTurnSuccess(
        language === 'bn'
          ? 'কাস্টম Metered TURN Key এনক্রিপ্ট করে সেভ ও চালু হয়েছে।'
          : 'Custom Metered TURN key saved (encrypted) and activated.'
      );
    } catch (err) {
      setTurnError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevertToOpenRelay = async () => {
    if (!session?.access_token) return;
    setRemoving(true);
    setTurnError(null);
    setTurnSuccess(null);
    try {
      const resp = await fetch('/api/settings/turn', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!resp.ok) {
        throw new Error('Could not remove custom key.');
      }
      setCustomConfigured(false);
      setMaskedAppName(null);
      onIceServersReady([...OPEN_RELAY_ICE_SERVERS], 'openrelay');
      setTurnSuccess(
        language === 'bn'
          ? 'ফ্রি Open Relay TURN চালু করা হয়েছে।'
          : 'Switched back to Open Relay Free TURN.'
      );
    } catch (err) {
      setTurnError(err instanceof Error ? err.message : 'Failed to reset TURN.');
    } finally {
      setRemoving(false);
    }
  };

  const isMeteredActive = turnSource === 'metered';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'bn' ? 'TURN সেটিংস' : 'TURN Settings'}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#0D131D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-400" />
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              {language === 'bn' ? 'TURN কানেকশন সেটিংস' : 'TURN Settings'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Active Open Relay / Custom Metered Status */}
          <div className="space-y-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                {isMeteredActive
                  ? language === 'bn'
                    ? 'কাস্টম Metered TURN চালু আছে'
                    : 'Custom Metered TURN is Active'
                  : language === 'bn'
                  ? 'Open Relay Free TURN চালু আছে'
                  : 'Open Relay Free TURN is Active'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-emerald-100/85">
              {isMeteredActive
                ? language === 'bn'
                  ? `আপনার নিজস্ব Metered রিলে (${maskedAppName || 'custom'}) দিয়ে ${activeIceServers.length}টি সার্ভার চালু আছে।`
                  : `Using your dedicated Metered relay (${maskedAppName || 'custom'}) with ${activeIceServers.length} ICE servers.`
                : language === 'bn'
                ? 'কোনো API Key ছাড়াই ফ্রি Metered Open Relay (UDP/TCP/TLS 80 & 443) চালু আছে এবং ক্যামেরা QR ফোনে অটো পাঠানো হচ্ছে।'
                : 'No API keys required. Free Metered Open Relay (UDP, TCP & TLS on ports 80/443) is active and sent to camera phones automatically.'}
            </p>
          </div>

          {/* Simple Test Connection Button */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={testingConn}
              onClick={() => void handleTestConnection()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 text-sm font-bold text-white transition-colors hover:bg-sky-500 disabled:opacity-60"
            >
              {testingConn ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Wifi className="h-4 w-4" />
              )}
              {testingConn
                ? language === 'bn'
                  ? 'কানেকশন টেস্ট হচ্ছে…'
                  : 'Testing Connection…'
                : language === 'bn'
                ? 'Test Connection (কানেকশন টেস্ট)'
                : 'Test Connection'}
            </button>

            {testResult && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  testResult.turnOk
                    ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                    : testResult.stunOk
                    ? 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                    : 'border-red-500/40 bg-red-950/40 text-red-200'
                }`}
              >
                {testResult.summary} ({testResult.candidateCount} ICE candidates)
              </div>
            )}
          </div>

          {/* Optional Custom Metered Secret Key Section */}
          <details className="rounded-xl border border-slate-800 bg-slate-900/50">
            <summary className="cursor-pointer select-none px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white">
              {language === 'bn'
                ? 'ঐচ্ছিক: নিজস্ব Metered Secret Key ব্যবহার করুন'
                : 'Optional: Custom Metered Secret Key'}
            </summary>

            <div className="space-y-3 border-t border-slate-800 p-3.5">
              {!isSupabaseConfigured || !session ? (
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {language === 'bn'
                    ? 'এখন কোনো কী লাগবে না—ফ্রি Open Relay ইতিমধ্যেই চালু আছে। নিজস্ব Metered Secret Key এনক্রিপ্ট করে সেভ করতে চাইলে Supabase অর্গানাইজার লগইন চালু করে সাইন ইন করুন।'
                    : 'No key needed — free Open Relay is already active. Sign in as an organizer (with Supabase configured) if you want to store a dedicated Metered Secret Key encrypted on the server.'}
                </p>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-100">
                        {session.user.email}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {statusLoading
                          ? 'Checking status…'
                          : customConfigured
                          ? `Saved Metered: ${maskedAppName || '••••'}`
                          : language === 'bn'
                          ? 'ফ্রি Open Relay চালু আছে'
                          : 'Using Open Relay Free TURN'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-medium text-slate-200 hover:bg-slate-700"
                    >
                      <LogOut className="h-3 w-3" />
                      {language === 'bn' ? 'লগআউট' : 'Sign Out'}
                    </button>
                  </div>

                  <form onSubmit={(e) => void handleSaveCustomMetered(e)} className="space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-300">
                        Metered App Name
                      </label>
                      <input
                        type="text"
                        required
                        value={appName}
                        onChange={(e) => setAppName(e.target.value)}
                        placeholder="e.g. my-pitchcast.metered.live"
                        autoComplete="off"
                        className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-slate-300">
                        Metered Secret Key (Encrypted)
                      </label>
                      <div className="relative">
                        <input
                          type={showSecretKey ? 'text' : 'password'}
                          required
                          value={secretKey}
                          onChange={(e) => setSecretKey(e.target.value)}
                          placeholder="••••••••••••••••••••••••"
                          autoComplete="new-password"
                          className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 pr-10 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecretKey((s) => !s)}
                          className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-white"
                          aria-label={showSecretKey ? 'Hide key' : 'Show key'}
                        >
                          {showSecretKey ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {turnError && (
                      <div className="rounded-lg border border-red-500/40 bg-red-950/35 px-3 py-2 text-xs text-red-200">
                        {turnError}
                      </div>
                    )}
                    {turnSuccess && (
                      <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{turnSuccess}</span>
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={saving || removing}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
                      >
                        {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                        {language === 'bn' ? 'সেভ করুন' : 'Save Key'}
                      </button>

                      {customConfigured && (
                        <button
                          type="button"
                          disabled={saving || removing}
                          onClick={() => void handleRevertToOpenRelay()}
                          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {language === 'bn' ? 'রিসেট' : 'Use Free'}
                        </button>
                      )}
                    </div>
                  </form>
                </>
              )}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
};
