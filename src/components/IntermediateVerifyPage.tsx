import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, Check, ShieldAlert } from 'lucide-react';
import { getAppCheckHeaders } from '../lib/firebase';
import type { KeySessionView, SiteSettings } from '../types/raavankingx';
import { BrandMark } from './BrandMark';

interface IntermediateVerifyPageProps {
  deviceId: string;
  siteSettings: SiteSettings;
  onReturnToActivation: () => void;
}

export function IntermediateVerifyPage({
  deviceId,
  siteSettings,
  onReturnToActivation,
}: IntermediateVerifyPageProps) {
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get('sessionId') || '';
  const step = params.get('step') || '';
  const status = params.get('status') || 'pending';

  const [session, setSession] = useState<KeySessionView | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    getAppCheckHeaders()
      .then((appCheckHeaders) =>
        fetch(`/api/key-sessions/${encodeURIComponent(sessionId)}?deviceId=${encodeURIComponent(deviceId)}`, {
          headers: appCheckHeaders,
        })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.session) setSession(data.session);
      })
      .catch(() => undefined);
  }, [sessionId, deviceId]);

  const isSuccess = status === 'verified';

  const statusCopy: Record<string, { title: string; detail: string }> = {
    verified: {
      title: `Step ${step || ''} Verified Successfully`.trim(),
      detail: 'The server validated your signed AroLinks callback token and recorded this step.',
    },
    verification_unconfigured: {
      title: 'Callback Verification Not Configured',
      detail:
        'AROLINKS_CALLBACK_SECRET is not configured on the server, so this application refuses to falsely mark the advertisement step as verified.',
    },
    invalid_signature: {
      title: 'Invalid Callback Signature',
      detail: 'The AroLinks HMAC signature did not match the server secret.',
    },
    replay_rejected: {
      title: 'Replay Request Rejected',
      detail: 'This verification token nonce has already been consumed.',
    },
    duplicate_rejected: {
      title: 'Step Already Completed',
      detail: 'Duplicate completion attempts for the same step are blocked by the server.',
    },
    expired: {
      title: 'Session Expired',
      detail: 'This verification token expired. Please return and generate a fresh session.',
    },
    invalid_token: {
      title: 'Invalid Verification Token',
      detail: 'The signed step identifier could not be verified.',
    },
    bot_blocked: {
      title: 'Automated / Bot Bypass Blocked',
      detail:
        'Suspicious automated or instant callback bypass activity was blocked. Please complete the AroLinks verification steps normally in your browser.',
    },
  };

  const info = statusCopy[status] || {
    title: 'Verification Gateway',
    detail: 'Checking server-side step verification state.',
  };

  async function handleCopyKey() {
    if (!session?.issuedKeyCode) return;
    try {
      await navigator.clipboard.writeText(session.issuedKeyCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-screen rkx-ambient-bg flex flex-col items-center justify-center px-4 py-10">
      <div className="max-w-md w-full rounded-[26px] border rkx-card p-7 sm:p-8 text-center">
        <div className="flex justify-center">
          <BrandMark brandName={siteSettings.brandName} logoUrl={siteSettings.logoUrl} size="lg" shape="square" animated />
        </div>

        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] rkx-text-accent">
          {siteSettings.brandName} Verification Gateway
        </p>

        <div className="mt-4 flex justify-center">
          {isSuccess ? (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <CheckCircle2 className="h-6 w-6" />
            </div>
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 rkx-text-brand-accent border border-amber-500/30">
              <ShieldAlert className="h-6 w-6" />
            </div>
          )}
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold rkx-text-primary">{info.title}</h1>
        <p className="mt-2 text-sm rkx-text-muted leading-relaxed">{info.detail}</p>

        {session && (
          <div className="mt-6 rounded-2xl border rkx-border rkx-surface p-4 text-left space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="rkx-text-muted">Completed Steps</span>
              <span className="font-mono-tabular font-semibold rkx-text-accent">
                {session.completedSteps} / {session.requiredSteps}
              </span>
            </div>
            {session.issuedKeyCode && (
              <div className="pt-2 border-t rkx-border flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-300 font-semibold">Final Access Key Issued</p>
                  <p className="font-mono-tabular text-sm font-bold rkx-text-primary truncate">
                    {session.issuedKeyCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onReturnToActivation}
          className="mt-7 w-full inline-flex items-center justify-center gap-2 rounded-2xl rkx-cta-primary px-5 py-3.5 text-sm font-bold shadow-[0_10px_30px_rgba(56,189,248,0.25)] hover:opacity-95 transition-opacity"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Activation Page
        </button>

        <p className="mt-6 text-[11px] uppercase tracking-[0.18em] rkx-text-muted">{siteSettings.poweredByText}</p>
      </div>
    </div>
  );
}
