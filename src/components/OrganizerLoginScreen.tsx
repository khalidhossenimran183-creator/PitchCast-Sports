import React, { useState } from 'react';
import { Camera, Check, ClipboardList, Copy, Globe, KeyRound, Radio, ShieldCheck, X } from 'lucide-react';
import { Language } from '../types/broadcast';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const REQUIRED_ENV_VARS = [
  { name: 'VITE_SUPABASE_URL', noteEn: 'Supabase Project URL (public)', noteBn: 'Supabase Project URL' },
  { name: 'VITE_SUPABASE_ANON_KEY', noteEn: 'Supabase anon/publishable key', noteBn: 'Supabase anon key' },
  { name: 'SUPABASE_URL', noteEn: 'Same Supabase Project URL (server)', noteBn: 'একই Supabase URL (সার্ভার)' },
  { name: 'SUPABASE_SERVICE_ROLE_KEY', noteEn: 'Private server key (Vercel only)', noteBn: 'প্রাইভেট সার্ভার কী (শুধু Vercel)' },
  { name: 'BYOK_SECRET_KEY', noteEn: '64 hex chars (32 random bytes)', noteBn: '৬৪ অক্ষরের hex কী (সার্ভার এনক্রিপশন)' },
];

interface OrganizerLoginScreenProps {
  language: Language;
  onToggleLanguage: () => void;
  /** Optional close handler if opened as an overlay when env vars are not configured yet */
  onClose?: () => void;
}

export const OrganizerLoginScreen: React.FC<OrganizerLoginScreenProps> = ({
  language,
  onToggleLanguage,
  onClose,
}) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [guestHostId, setGuestHostId] = useState('');
  const [guestSlot, setGuestSlot] = useState(1);

  const handleGuestOpen = (target: 'cam' | 'score') => {
    const cleanHost = guestHostId.trim().toUpperCase();
    if (!cleanHost) return;
    if (target === 'cam') {
      window.location.href = `/cam?host=${encodeURIComponent(cleanHost)}&slot=${guestSlot}`;
    } else {
      window.location.href = `/score?host=${encodeURIComponent(cleanHost)}`;
    }
  };

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      window.setTimeout(() => setCopiedKey((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/`,
      },
    });
    if (oauthErr) {
      setError(oauthErr.message);
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      if (authMode === 'signup') {
        const { error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/` },
        });
        if (signUpErr) throw signUpErr;
        setNotice(
          language === 'bn'
            ? 'ইমেইল চেক করুন — কনফার্মেশন লিংক পাঠানো হয়েছে।'
            : 'Check your email to confirm your organizer account.'
        );
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#080B10] px-4 py-8 text-slate-100">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-800 bg-[#0D131D] shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-slate-800/90 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600/20 text-red-400">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold leading-none tracking-wide text-white">
                PitchCast Studio
              </h1>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {language === 'bn' ? 'অর্গানাইজার লগইন' : 'Organizer Login'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              {language === 'bn' ? 'EN' : 'বাংলা'}
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-4 p-5">
          {!isSupabaseConfigured ? (
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 text-emerald-100">
                <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  {language === 'bn'
                    ? 'কোনো সেটআপ ছাড়াই লাইভ করতে পারবেন!'
                    : 'No setup needed to go live!'}
                </p>
                <p className="mt-1.5 text-emerald-100/85">
                  {language === 'bn'
                    ? 'সাধারণ ইউজারদের কোনো API Key বা পাসওয়ার্ড দিতে হবে না। ফ্রি ৪G/৫G ক্যামেরা রিলে আগে থেকেই চালু আছে, আর একাধিক ম্যাচ আলাদা রাখতে Match Room + ৪-ডিজিট PIN ব্যবহার করুন।'
                    : 'Regular users do not need any API keys or extra setup. Free 4G/5G camera relay is already active automatically, and Match Rooms + 4-digit PIN keep every match separate.'}
                </p>
              </div>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] w-full rounded-xl bg-sky-600 text-sm font-bold text-white transition-colors hover:bg-sky-500"
                >
                  {language === 'bn' ? 'স্টুডিও ব্যবহার শুরু করুন' : 'Continue to Studio'}
                </button>
              )}

              <details className="rounded-xl border border-slate-800 bg-slate-900/50">
                <summary className="cursor-pointer select-none px-3.5 py-2.5 text-[11px] font-medium text-slate-400 hover:text-slate-200">
                  {language === 'bn'
                    ? 'অ্যাপ মালিকের জন্য (ঐচ্ছিক): লগইন ও কাস্টম Metered Key চালু করুন'
                    : 'For app owner only (optional): Enable login & custom Metered keys'}
                </summary>
                <div className="space-y-2.5 border-t border-slate-800/80 p-3.5">
                  <p className="text-[11px] text-slate-400">
                    {language === 'bn'
                      ? 'এটি সাধারণ ইউজারদের জন্য নয় — শুধু সাইট মালিক একবার Vercel → Settings → Environment Variables-এ যোগ করলে লগইন চালু হবে:'
                      : 'Only the site owner sets these once in Vercel → Settings → Environment Variables (never required for regular users):'}
                  </p>
                  <div className="space-y-1.5">
                    {REQUIRED_ENV_VARS.map((item) => (
                      <div
                        key={item.name}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono-tabular text-[11px] font-semibold text-amber-200">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {language === 'bn' ? item.noteBn : item.noteEn}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.name, item.name)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-medium text-slate-200 hover:bg-slate-700"
                        >
                          {copiedKey === item.name ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              {language === 'bn' ? 'কপি' : 'Copied'}
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              {language === 'bn' ? 'কপি' : 'Copy'}
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            </div>
          ) : (
            <>
              <div className="space-y-2 rounded-xl border border-sky-500/25 bg-sky-950/25 px-3.5 py-2.5 text-xs leading-relaxed text-sky-200">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>
                    {language === 'bn'
                      ? 'লগইন করুন — ফ্রি Open Relay TURN আগে থেকেই চালু থাকবে; ক্যামেরা QR ও স্কোরার QR লগইন ছাড়াই চলবে।'
                      : 'Sign in to open your studio. Free Open Relay TURN is active automatically, and Camera QR & Scorer QR work without login.'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60"
              >
                {language === 'bn' ? 'Google দিয়ে লগইন করুন' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                <div className="h-px flex-1 bg-slate-800" />
                <span>{language === 'bn' ? 'অথবা ইমেইল' : 'or email'}</span>
                <div className="h-px flex-1 bg-slate-800" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="organizer@example.com"
                  autoComplete="email"
                  className="min-h-[42px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    language === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 chars)'
                  }
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  className="min-h-[42px] w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                {error && (
                  <p className="rounded-lg border border-red-500/35 bg-red-950/30 px-3 py-2 text-xs text-red-300">
                    {error}
                  </p>
                )}
                {notice && (
                  <p className="rounded-lg border border-emerald-500/35 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-300">
                    {notice}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] w-full rounded-xl bg-sky-600 text-sm font-bold text-white transition-colors hover:bg-sky-500 disabled:opacity-60"
                >
                  {authMode === 'signin'
                    ? language === 'bn'
                      ? 'লগইন করুন'
                      : 'Sign In'
                    : language === 'bn'
                    ? 'নতুন একাউন্ট খুলুন'
                    : 'Create Organizer Account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                    setError(null);
                    setNotice(null);
                  }}
                  className="w-full text-center text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  {authMode === 'signin'
                    ? language === 'bn'
                      ? 'নতুন একাউন্ট তৈরি করুন'
                      : 'Need an account? Sign up'
                    : language === 'bn'
                    ? 'আগে থেকেই একাউন্ট আছে? লগইন করুন'
                    : 'Already have an account? Sign in'}
                </button>
              </form>

              <div className="flex items-center justify-center gap-1.5 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400">
                <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                <span>
                  {language === 'bn'
                    ? 'ফ্রি Open Relay TURN চালু আছে — চাইলে পরে কাস্টম Metered Key বসাতে পারবেন'
                    : 'Open Relay Free TURN is active — custom Metered key optional'}
                </span>
              </div>

              {/* Guest Camera / Scorer quick join (NO LOGIN REQUIRED) */}
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <div className="text-[11px] font-semibold text-slate-200">
                  {language === 'bn'
                    ? 'ক্যামেরা বা স্কোরার হিসেবে ঢুকুন (লগইন লাগবে না)'
                    : 'Join as Camera or Scorer (No login needed)'}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={guestHostId}
                    onChange={(e) => setGuestHostId(e.target.value.toUpperCase())}
                    placeholder="PCS-XXXXXX"
                    className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 font-mono-tabular text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <select
                    value={guestSlot}
                    onChange={(e) => setGuestSlot(Number(e.target.value))}
                    aria-label="Camera slot"
                    className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                  >
                    {Array.from({ length: 10 }, (_, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        CAM {idx + 1}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!guestHostId.trim()}
                    onClick={() => handleGuestOpen('cam')}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-sky-600/90 px-2.5 text-[11px] font-bold text-white hover:bg-sky-500 disabled:opacity-40"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {language === 'bn' ? 'ক্যামেরা যুক্ত করুন' : 'Open Camera'}
                  </button>
                  <button
                    type="button"
                    disabled={!guestHostId.trim()}
                    onClick={() => handleGuestOpen('score')}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-40"
                  >
                    <ClipboardList className="h-3.5 w-3.5 text-amber-400" />
                    {language === 'bn' ? 'স্কোরার পেজ' : 'Open Scorer'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
