import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  KeyRound,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { getSavedActiveSessionId, saveActiveSessionId } from '../lib/device';
import { getAppCheckHeaders } from '../lib/firebase';
import { DEFAULT_LOGO_URL, handleLogoError, safeHref } from '../lib/url';
import type {
  KeySessionView,
  KeySettings,
  SiteSettings,
} from '../types/raavankingx';
import { BrandMark } from './BrandMark';
import { SocialLinksBar } from './SocialLinksBar';

interface ActivationPageProps {
  deviceId: string;
  siteSettings: SiteSettings;
  keySettings: KeySettings;
  onActivated: () => Promise<void> | void;
  onOpenAnnouncement: () => void;
}

function renderSplitBrandName(brandName: string) {
  const clean = (brandName || 'RaavanKingX').trim();
  const idx = clean.toLowerCase().indexOf('king');
  if (idx > 0) {
    return (
      <>
        <span className="rkx-text-primary">{clean.slice(0, idx)}</span>
        <span className="rkx-text-brand-accent">{clean.slice(idx)}</span>
      </>
    );
  }
  return <span className="rkx-text-brand-accent">{clean}</span>;
}

async function solveKeyBotChallenge(
  deviceId: string,
  appCheckHeaders: Record<string, string>
): Promise<{ challengeToken: string; challengeNonce: string }> {
  const challengeRes = await fetch(`/api/keys/challenge?deviceId=${encodeURIComponent(deviceId)}`, {
    headers: appCheckHeaders,
    cache: 'no-store',
  });
  const challengeText = await challengeRes.text();
  let challengeData: { challengeToken?: string; difficulty?: number; error?: string } = {};
  try {
    challengeData = JSON.parse(challengeText);
  } catch {
    throw new Error(`Security challenge check failed (HTTP ${challengeRes.status}).`);
  }
  if (!challengeRes.ok || !challengeData.challengeToken) {
    throw new Error(challengeData.error || `Security challenge failed (HTTP ${challengeRes.status}).`);
  }

  const token = challengeData.challengeToken;
  const difficulty = Math.max(1, Math.min(5, Number(challengeData.difficulty) || 3));
  const prefix = '0'.repeat(difficulty);
  const encoder = new TextEncoder();

  for (let nonce = 0; nonce < 250000; nonce++) {
    const buf = await crypto.subtle.digest('SHA-256', encoder.encode(`${token}:${nonce}`));
    const bytes = new Uint8Array(buf);
    let hex = '';
    for (let i = 0; i < 4; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    if (hex.startsWith(prefix)) {
      return { challengeToken: token, challengeNonce: String(nonce) };
    }
    if (nonce > 0 && nonce % 400 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  throw new Error('Could not complete anti-bot challenge. Please retry.');
}

export function ActivationPage({
  deviceId,
  siteSettings,
  keySettings,
  onActivated,
  onOpenAnnouncement,
}: ActivationPageProps) {
  const [copiedDeviceId, setCopiedDeviceId] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [accessKey, setAccessKey] = useState('');
  const [botTrap, setBotTrap] = useState('');
  const [session, setSession] = useState<KeySessionView | null>(null);
  const [startingSession, setStartingSession] = useState(false);
  const [refreshingSession, setRefreshingSession] = useState(false);
  const [activating, setActivating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    const savedSid = getSavedActiveSessionId();
    if (!savedSid) return;
    let cancelled = false;
    getAppCheckHeaders()
      .then((appCheckHeaders) =>
        fetch(`/api/key-sessions/${encodeURIComponent(savedSid)}?deviceId=${encodeURIComponent(deviceId)}`, {
          headers: appCheckHeaders,
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.session) {
          setSession(data.session);
          if (data.session.issuedKeyCode) {
            setAccessKey(data.session.issuedKeyCode);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  async function handleCopyDeviceId() {
    try {
      await navigator.clipboard.writeText(deviceId);
      setCopiedDeviceId(true);
      setTimeout(() => setCopiedDeviceId(false), 1800);
    } catch {
      setErrorMsg('Clipboard access was blocked. Please copy your Device ID manually.');
    }
  }

  async function handlePasteKey() {
    setErrorMsg(null);
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) {
        setAccessKey(clip.trim());
      } else {
        setInfoMsg('Clipboard is empty. Copy your generated key first.');
      }
    } catch {
      setErrorMsg('Clipboard read permission was denied. Paste manually with Ctrl+V.');
    }
  }

  async function handleCopyGeneratedKey(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(true);
      setAccessKey(code);
      setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      setAccessKey(code);
    }
  }

  async function parseApiResponse(res: Response) {
    const rawText = await res.text();
    try {
      return JSON.parse(rawText);
    } catch {
      return {
        error: `Server returned HTTP ${res.status}${rawText ? `: ${rawText.slice(0, 140)}` : ''}`,
      };
    }
  }

  async function handleGenerateKey() {
    setErrorMsg(null);
    setInfoMsg(null);
    setStartingSession(true);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const pow = await solveKeyBotChallenge(deviceId, appCheckHeaders);
      const res = await fetch('/api/key-sessions/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          deviceId,
          challengeToken: pow.challengeToken,
          challengeNonce: pow.challengeNonce,
          botTrap,
        }),
      });
      const data = await parseApiResponse(res);
      if (!res.ok) {
        setErrorMsg(data.error || `Unable to start AroLinks key generation session (HTTP ${res.status}).`);
        return;
      }
      setSession(data.session);
      saveActiveSessionId(data.session.sessionId);
      setInfoMsg(
        `Session created (${data.session.requiredSteps} verification ${
          data.session.requiredSteps === 1 ? 'step' : 'steps'
        }). Complete each AroLinks step and return via the callback redirect.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Connection error while starting key generation session: ${err.message}`
          : 'Connection error while starting key generation session.'
      );
    } finally {
      setStartingSession(false);
    }
  }

  async function handleRefreshSession() {
    if (!session) return;
    setRefreshingSession(true);
    setErrorMsg(null);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const res = await fetch(
        `/api/key-sessions/${encodeURIComponent(session.sessionId)}?deviceId=${encodeURIComponent(deviceId)}`,
        { headers: appCheckHeaders }
      );
      const data = await parseApiResponse(res);
      if (res.ok && data.session) {
        setSession(data.session);
        if (data.session.issuedKeyCode) {
          setAccessKey(data.session.issuedKeyCode);
          setInfoMsg('All verification steps confirmed! Your Access Key is ready below.');
        }
      } else if (!res.ok) {
        setErrorMsg(data.error || `Could not refresh verification status (HTTP ${res.status}).`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not refresh verification status.');
    } finally {
      setRefreshingSession(false);
    }
  }

  async function handleVerifyAndOpen(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = accessKey.trim();
    if (!cleaned) {
      setErrorMsg('Please enter or paste your Access Key.');
      return;
    }
    setActivating(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const pow = await solveKeyBotChallenge(deviceId, appCheckHeaders);
      const res = await fetch('/api/keys/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...appCheckHeaders },
        body: JSON.stringify({
          deviceId,
          keyCode: cleaned,
          challengeToken: pow.challengeToken,
          challengeNonce: pow.challengeNonce,
          botTrap,
        }),
      });
      const data = await parseApiResponse(res);
      if (!res.ok) {
        setErrorMsg(data.error || `Key verification failed (HTTP ${res.status}).`);
        return;
      }
      saveActiveSessionId(null);
      await onActivated();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? `Connection error while verifying key: ${err.message}` : 'Connection error while verifying key.'
      );
    } finally {
      setActivating(false);
    }
  }

  return (
    <div className="min-h-screen rkx-ambient-bg flex flex-col">
      <main className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-[460px]">
          <div className="rounded-[28px] border rkx-card overflow-hidden">
            {/* Admin-uploaded Key Verify Custom Photo / Hero Image */}
            {siteSettings.activationPhotoUrl && (
              <div className="relative aspect-[16/8] w-full overflow-hidden border-b rkx-border rkx-surface">
                <img
                  src={siteSettings.activationPhotoUrl}
                  alt={`${siteSettings.brandName} Key Verification`}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent flex items-end p-4">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-white drop-shadow">
                    {siteSettings.brandName} · Official Access Verification
                  </p>
                </div>
              </div>
            )}

            <div className="p-6 sm:p-7">
              {/* Header Row */}
              <div className="flex items-center gap-4">
                <BrandMark
                  brandName={siteSettings.brandName}
                  logoUrl={siteSettings.logoUrl}
                  size="md"
                  shape="square"
                  animated
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight truncate">
                      {renderSplitBrandName(siteSettings.brandName)}
                    </h1>
                    <ShieldCheck className="h-5 w-5 rkx-text-accent shrink-0" />
                  </div>
                  <p className="mt-0.5 text-xs sm:text-[13px] rkx-text-muted leading-snug">
                    Access Key Verification · Exam Books &amp; TCS CBT Mock Tests
                  </p>
                </div>
              </div>

              {/* Device ID Card */}
              <div className="mt-6 rounded-2xl border rkx-surface p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] rkx-text-accent uppercase">
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>Your Device ID</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDeviceId}
                    className="inline-flex items-center gap-1.5 rounded-xl border rkx-border rkx-surface-2 px-3 py-1.5 text-xs font-semibold rkx-text-primary transition-colors whitespace-nowrap shrink-0"
                  >
                    {copiedDeviceId ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 rkx-text-accent" />
                    )}
                    {copiedDeviceId ? 'Copied' : 'Copy ID'}
                  </button>
                </div>

                <p className="mt-2.5 font-mono-tabular text-[15px] sm:text-base font-bold tracking-wide rkx-text-primary break-all">
                  {deviceId}
                </p>

                <p className="mt-2 text-xs rkx-text-muted leading-relaxed">
                  No login required. Share this Device ID with Admin for Free Access or bind your Access Key.
                </p>
              </div>

              {/* GENERATE KEY Button */}
              <div className="mt-5">
                <button
                  type="button"
                  onClick={handleGenerateKey}
                  disabled={startingSession || !keySettings.keyGenerationEnabled || !keySettings.arolinksEnabled}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl rkx-cta-primary px-5 py-4 text-sm font-extrabold tracking-wider uppercase shadow-[0_12px_32px_rgba(34,211,238,0.22)] hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
                >
                  <Sparkles className="h-4 w-4" />
                  {startingSession
                    ? 'CREATING SESSION...'
                    : !keySettings.keyGenerationEnabled || !keySettings.arolinksEnabled
                      ? 'KEY GENERATION PAUSED'
                      : 'GENERATE KEY'}
                </button>
              </div>

              {/* Active Key-Generation Session Progress */}
              {session && (
                <div className="mt-5 rounded-2xl border rkx-surface p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold rkx-text-accent">
                        Verification Progress ({session.completedSteps}/{session.requiredSteps})
                      </p>
                      <p className="text-[11px] font-mono-tabular rkx-text-muted">{session.sessionId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRefreshSession}
                      disabled={refreshingSession}
                      className="inline-flex items-center gap-1.5 rounded-xl border rkx-border rkx-surface-2 px-3 py-1.5 text-xs font-medium rkx-text-primary transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${refreshingSession ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <div className="space-y-2">
                    {session.steps.map((step) => (
                      <div
                        key={step.stepIndex}
                        className="flex items-center justify-between gap-3 rounded-xl border rkx-border rkx-card-flat px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium rkx-text-primary truncate">
                            Step {step.stepIndex}: {step.label}
                          </p>
                          <p className="text-[11px] rkx-text-muted">
                            {step.status === 'verified' ? 'Verified by server callback' : 'Complete AroLinks gate'}
                          </p>
                        </div>
                        {step.status === 'verified' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                            <Check className="h-3.5 w-3.5" />
                            Verified
                          </span>
                        ) : safeHref(step.shortUrl) ? (
                          <a
                            href={safeHref(step.shortUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl rkx-cta-primary px-3 py-1.5 text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-xs rkx-text-muted shrink-0">Unavailable</span>
                        )}
                      </div>
                    ))}
                  </div>

                  {session.issuedKeyCode && (
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                          Generated Activation Key
                        </p>
                        <p className="font-mono-tabular text-sm font-bold rkx-text-primary truncate">
                          {session.issuedKeyCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyGeneratedKey(session.issuedKeyCode!)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30 transition-colors whitespace-nowrap shrink-0"
                      >
                        {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedKey ? 'Copied' : 'Copy Key'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ENTER ACCESS KEY Form */}
              <form onSubmit={handleVerifyAndOpen} className="mt-6 space-y-4">
                <input
                  type="text"
                  name="website_hp"
                  value={botTrap}
                  onChange={(e) => setBotTrap(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="sr-only pointer-events-none"
                />
                <div>
                  <label
                    htmlFor="rkx-access-key"
                    className="block text-[11px] font-bold tracking-[0.12em] rkx-text-muted uppercase mb-2.5"
                  >
                    Enter Access Key
                  </label>
                  <div className="flex items-stretch gap-2.5">
                    <div className="flex-1 min-w-0 flex items-center gap-2.5 rounded-2xl border rkx-surface px-3.5 focus-within:border-cyan-400/60 transition-colors">
                      <KeyRound className="h-4 w-4 rkx-text-muted shrink-0" />
                      <input
                        id="rkx-access-key"
                        type="text"
                        value={accessKey}
                        onChange={(e) => setAccessKey(e.target.value)}
                        placeholder="RKX-XXXXXX-XXXXXX-XXXX"
                        autoComplete="off"
                        className="w-full min-w-0 bg-transparent py-3.5 font-mono-tabular text-sm rkx-text-primary placeholder:opacity-50 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handlePasteKey}
                      className="inline-flex items-center gap-2 rounded-2xl border rkx-border rkx-surface-2 px-4 py-3.5 text-sm font-semibold rkx-text-primary transition-colors whitespace-nowrap shrink-0"
                    >
                      <ClipboardPaste className="h-4 w-4 rkx-text-accent" />
                      Paste
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-600 dark:text-rose-300">
                    <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-3.5 text-xs rkx-text-accent">
                    {infoMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={activating}
                  className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl rkx-cta-reversed px-5 py-4 text-sm font-bold shadow-[0_12px_32px_rgba(147,51,234,0.22)] hover:opacity-95 disabled:opacity-50 transition-opacity"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {activating ? 'Verifying Key...' : 'Verify Key & Open Website'}
                </button>
              </form>

              {(siteSettings.announcementEnabled || (siteSettings.telegramEnabled && siteSettings.telegramUrl)) && (
                <div className="mt-5 pt-4 border-t rkx-border flex items-center justify-between gap-3">
                  {siteSettings.announcementEnabled ? (
                    <button
                      type="button"
                      onClick={onOpenAnnouncement}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold rkx-text-brand-accent hover:opacity-80 transition-opacity"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      Latest Updates
                    </button>
                  ) : (
                    <span />
                  )}
                  {siteSettings.telegramEnabled && safeHref(siteSettings.telegramUrl) && (
                    <a
                      href={safeHref(siteSettings.telegramUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold rkx-text-accent hover:opacity-80 transition-opacity whitespace-nowrap shrink-0"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Join {siteSettings.telegramChannelName || 'Telegram'}
                    </a>
                  )}
                </div>
              )}

              {/* All Configured Social Media Links */}
              <SocialLinksBar siteSettings={siteSettings} compact />
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2.5">
            <img
              src={siteSettings.logoUrl || DEFAULT_LOGO_URL}
              alt={siteSettings.brandName}
              referrerPolicy="no-referrer"
              onError={handleLogoError}
              className="h-6 w-6 rounded-lg object-cover border rkx-border shrink-0"
            />
            <p className="text-center text-xs sm:text-sm font-extrabold tracking-[0.16em] uppercase rkx-text-brand-accent">
              {siteSettings.poweredByText}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
