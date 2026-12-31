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
  X,
} from 'lucide-react';
import { Language } from '../types/broadcast';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export interface TurnSettingsModalProps {
  language: Language;
  session: Session | null;
  activeIceCount: number;
  onIceServersReady: (iceServers: RTCIceServer[], ttl: number) => void;
  onTurnConfigured?: (configured: boolean) => void;
  onClose: () => void;
}

export const TurnSettingsModal: React.FC<TurnSettingsModalProps> = ({
  language,
  session,
  activeIceCount,
  onIceServersReady,
  onTurnConfigured,
  onClose,
}) => {
  // Auth form state
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // TURN BYOK form state
  const [turnTokenId, setTurnTokenId] = useState('');
  const [apiToken, setApiToken] = useState('');
  const [showApiToken, setShowApiToken] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [maskedTokenId, setMaskedTokenId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [turnError, setTurnError] = useState<string | null>(null);
  const [turnSuccess, setTurnSuccess] = useState<string | null>(null);

  const loadTurnStatus = async (accessToken: string) => {
    setStatusLoading(true);
    try {
      const resp = await fetch('/api/settings/turn', {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        configured?: boolean;
        maskedTokenId?: string | null;
      };
      const isCfg = Boolean(data.configured);
      setConfigured(isCfg);
      setMaskedTokenId(data.maskedTokenId ?? null);
      onTurnConfigured?.(isCfg);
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
      setConfigured(false);
      setMaskedTokenId(null);
    }
  }, [session?.access_token]);

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setAuthError(null);
    setAuthBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (error) {
      setAuthError(error.message);
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);

    try {
      if (authMode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/` },
        });
        if (error) throw error;
        setAuthNotice(
          language === 'bn'
            ? 'ইমেইল চেক করুন — কনফার্মেশন লিংক পাঠানো হয়েছে।'
            : 'Check your email to confirm your organizer account.'
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setTurnTokenId('');
    setApiToken('');
    setTurnSuccess(null);
    setTurnError(null);
  };

  const generateTempCredentials = async (accessToken: string, quiet = false) => {
    if (!quiet) {
      setTesting(true);
      setTurnError(null);
      setTurnSuccess(null);
    }
    try {
      const resp = await fetch('/api/turn-credentials', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        cache: 'no-store',
      });
      const data = (await resp.json()) as {
        iceServers?: RTCIceServer[];
        ttl?: number;
        error?: string;
      };
      if (!resp.ok || !Array.isArray(data.iceServers)) {
        throw new Error(data.error || 'Could not generate temporary TURN credentials.');
      }
      onIceServersReady(data.iceServers, data.ttl || 14400);
      setTurnSuccess(
        language === 'bn'
          ? `অস্থায়ী TURN ক্রেডেনশিয়াল চালু হয়েছে (${Math.round((data.ttl || 14400) / 3600)} ঘণ্টা মেয়াদ, ${data.iceServers.length} সার্ভার)`
          : `Temporary TURN credentials active (${Math.round((data.ttl || 14400) / 3600)}h TTL, ${data.iceServers.length} servers)`
      );
    } catch (err) {
      setTurnError(err instanceof Error ? err.message : 'Failed to test TURN credentials.');
    } finally {
      if (!quiet) setTesting(false);
    }
  };

  const handleSaveAndTest = async (e: React.FormEvent) => {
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
          turnTokenId: turnTokenId.trim(),
          apiToken: apiToken.trim(),
        }),
      });
      const data = (await resp.json()) as {
        configured?: boolean;
        maskedTokenId?: string;
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to save TURN settings.');
      }

      const isCfg = Boolean(data.configured);
      setConfigured(isCfg);
      setMaskedTokenId(data.maskedTokenId ?? null);
      onTurnConfigured?.(isCfg);
      // Immediately clear plaintext token input from browser memory
      setApiToken('');
      setTurnTokenId('');

      await generateTempCredentials(session.access_token, true);
    } catch (err) {
      setTurnError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'bn' ? 'TURN সেটিংস ও অর্গানাইজার লগইন' : 'TURN Settings'}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#0D131D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-xl font-bold tracking-wide text-white">
              {language === 'bn' ? 'Cloudflare TURN সেটিংস' : 'TURN Settings (BYOK)'}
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
          {!isSupabaseConfigured ? (
            <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-950/25 p-3.5 text-xs leading-relaxed text-amber-100">
              <p className="font-semibold text-amber-300">
                {language === 'bn'
                  ? 'Supabase এনভায়রনমেন্ট ভ্যারিয়েবল এখনও সেট করা হয়নি'
                  : 'Supabase Auth environment variables not configured yet'}
              </p>
              <p className="text-amber-100/80">
                {language === 'bn'
                  ? 'Vercel Project Settings → Environment Variables-এ নিচের মানগুলো যোগ করুন (ক্যামেরা ও স্কোরার QR লগইন ছাড়াই চলবে):'
                  : 'Add these in Vercel Project Settings → Environment Variables (Camera & Scorer QR work without login):'}
              </p>
              <ul className="space-y-0.5 font-mono-tabular text-[11px] text-amber-200">
                <li>• VITE_SUPABASE_URL</li>
                <li>• VITE_SUPABASE_ANON_KEY</li>
                <li>• SUPABASE_URL</li>
                <li>• SUPABASE_SERVICE_ROLE_KEY</li>
                <li>• BYOK_SECRET_KEY (64 hex chars)</li>
              </ul>
            </div>
          ) : !session ? (
            <div className="space-y-4">
              <p className="rounded-lg border border-sky-500/25 bg-sky-950/30 px-3 py-2 text-xs leading-relaxed text-sky-200">
                {language === 'bn'
                  ? 'শুধু অর্গানাইজারদের নিজের Cloudflare TURN Key এনক্রিপ্টেডভাবে সেভ করার জন্য লগইন দরকার। ক্যামেরা QR ও স্কোরার QR লগইন ছাড়াই চলবে।'
                  : 'Organizer login is only required to save your own encrypted Cloudflare TURN key. Camera QR and Scorer QR remain guest-accessible without login.'}
              </p>

              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60"
              >
                {language === 'bn' ? 'Google দিয়ে লগইন করুন' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <div className="h-px flex-1 bg-slate-800" />
                <span>{language === 'bn' ? 'অথবা ইমেইল' : 'or email'}</span>
                <div className="h-px flex-1 bg-slate-800" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-2.5">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="organizer@example.com"
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={language === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 chars)'}
                  className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                {authError && <p className="text-xs text-red-400">{authError}</p>}
                {authNotice && <p className="text-xs text-emerald-400">{authNotice}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[42px] w-full rounded-lg bg-sky-600 text-xs font-bold text-white transition-colors hover:bg-sky-500 disabled:opacity-60"
                >
                  {authMode === 'signin'
                    ? language === 'bn'
                      ? 'ইমেইল দিয়ে সাইন ইন'
                      : 'Sign In with Email'
                    : language === 'bn'
                    ? 'অর্গানাইজার একাউন্ট খুলুন'
                    : 'Create Organizer Account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                    setAuthError(null);
                    setAuthNotice(null);
                  }}
                  className="w-full text-center text-xs text-sky-400 hover:text-sky-300"
                >
                  {authMode === 'signin'
                    ? language === 'bn'
                      ? 'নতুন একাউন্ট তৈরি করুন'
                      : 'Need an account? Sign up'
                    : language === 'bn'
                    ? 'আগে থেকেই একাউন্ট আছে? সাইন ইন'
                    : 'Already have an account? Sign in'}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Signed-in header */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-100">{session.user.email}</div>
                  <div className="text-[11px] text-slate-400">
                    {statusLoading
                      ? 'Checking TURN status…'
                      : configured
                      ? `Saved: ${maskedTokenId || '••••'}`
                      : language === 'bn'
                      ? 'কোনো TURN Key সেভ করা নেই'
                      : 'No TURN key saved yet'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {language === 'bn' ? 'লগআউট' : 'Sign Out'}
                </button>
              </div>

              {activeIceCount > 0 ? (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    {language === 'bn'
                      ? `আপনার নিজস্ব Cloudflare TURN চালু (${activeIceCount} অস্থায়ী ICE সার্ভার)`
                      : `Your Cloudflare TURN is active (${activeIceCount} temp ICE servers)`}
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/20 px-3 py-2 text-[11px] leading-relaxed text-emerald-100/90">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    {language === 'bn'
                      ? 'সাধারণ ইউজারদের জন্য এটি লাগবে না — ফ্রি ৪G/৫G রিলে আগে থেকেই চালু আছে। নিজের Cloudflare একাউন্ট থাকলেই শুধু নিচে লিখুন।'
                      : 'Most users can skip this — free 4G/5G relay is already active automatically. Only fill this in if you have your own Cloudflare account.'}
                  </span>
                </div>
              )}

              {/* BYOK Save / Test Form */}
              <form onSubmit={handleSaveAndTest} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    TURN Token ID
                  </label>
                  <input
                    type="text"
                    required
                    value={turnTokenId}
                    onChange={(e) => setTurnTokenId(e.target.value)}
                    placeholder="e.g. f4b8c2a1e9..."
                    autoComplete="off"
                    className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    API Token (Encrypted AES-256-GCM)
                  </label>
                  <div className="relative">
                    <input
                      type={showApiToken ? 'text' : 'password'}
                      required
                      value={apiToken}
                      onChange={(e) => setApiToken(e.target.value)}
                      placeholder="••••••••••••••••••••••••"
                      autoComplete="new-password"
                      className="min-h-[40px] w-full rounded-lg border border-slate-700 bg-slate-900 px-3 pr-10 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiToken((s) => !s)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-white"
                      aria-label={showApiToken ? 'Hide token' : 'Show token'}
                    >
                      {showApiToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-500">
                    {language === 'bn'
                      ? 'API Token সার্ভারে এনক্রিপ্ট হয়ে সেভ থাকবে — ব্রাউজারে বা ক্যামেরা ফোনে কখনোই ফেরত পাঠানো হবে না।'
                      : 'Encrypted at rest on the server and never sent back to browsers or camera phones.'}
                  </p>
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
                    disabled={saving || testing}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-bold text-white transition-colors hover:bg-amber-500 disabled:opacity-60"
                  >
                    {saving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                    {language === 'bn' ? 'সেভ ও টেস্ট করুন' : 'Save / Test'}
                  </button>

                  {configured && (
                    <button
                      type="button"
                      disabled={saving || testing}
                      onClick={() => void generateTempCredentials(session.access_token)}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-60"
                    >
                      {testing && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}
                      {language === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
