import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Instagram,
  Lock,
  MessageCircle,
  Send,
  Youtube,
} from 'lucide-react';
import { DEFAULT_LOGO_URL, handleLogoError, safeHref } from '../lib/url';
import type { SiteSettings, SocialGateChannel } from '../types/raavankingx';

interface TelegramGateModalProps {
  siteSettings: SiteSettings;
  onVerified: () => void;
  previewMode?: boolean;
}

export function buildEffectiveSocialGateChannels(siteSettings: SiteSettings): SocialGateChannel[] {
  if (Array.isArray(siteSettings.socialGateChannels) && siteSettings.socialGateChannels.length > 0) {
    return siteSettings.socialGateChannels.filter((c) => c.enabled && c.url.trim());
  }

  const list: SocialGateChannel[] = [];
  if (siteSettings.telegramEnabled && siteSettings.telegramUrl?.trim()) {
    list.push({
      id: 'default_tg',
      platform: 'telegram',
      title: 'TELEGRAM',
      description: `Join ${siteSettings.telegramChannelName || siteSettings.brandName} on Telegram for updates & study PDFs!`,
      buttonText: 'JOIN NOW',
      url: siteSettings.telegramUrl.trim(),
      enabled: true,
    });
  }
  if (siteSettings.youtubeUrl?.trim()) {
    list.push({
      id: 'default_yt',
      platform: 'youtube',
      title: 'Subscribe on YouTube',
      description: `Watch official lectures & mock test walkthroughs on ${siteSettings.brandName}.`,
      buttonText: 'Subscribe Now',
      url: siteSettings.youtubeUrl.trim(),
      enabled: true,
    });
  }
  if (siteSettings.instagramUrl?.trim()) {
    list.push({
      id: 'default_ig',
      platform: 'instagram',
      title: 'Follow on Instagram',
      description: `Daily exam alerts, tricks, and reels on Instagram.`,
      buttonText: 'Follow Instagram',
      url: siteSettings.instagramUrl.trim(),
      enabled: true,
    });
  }
  if (siteSettings.whatsappUrl?.trim()) {
    list.push({
      id: 'default_wa',
      platform: 'whatsapp',
      title: 'Join WhatsApp Community',
      description: `Get instant updates directly on WhatsApp.`,
      buttonText: 'Join Now',
      url: siteSettings.whatsappUrl.trim(),
      enabled: true,
    });
  }
  return list;
}

function getPlatformVisual(platform: SocialGateChannel['platform']) {
  switch (platform) {
    case 'youtube':
      return {
        Icon: Youtube,
        iconBox: 'bg-red-50 text-red-600 border-red-200',
        btnClass: 'bg-red-600 hover:bg-red-700 text-white',
      };
    case 'instagram':
      return {
        Icon: Instagram,
        iconBox: 'bg-pink-50 text-pink-600 border-pink-200',
        btnClass: 'bg-[#E1306C] hover:bg-[#c8235a] text-white',
      };
    case 'whatsapp':
      return {
        Icon: MessageCircle,
        iconBox: 'bg-emerald-50 text-emerald-600 border-emerald-200',
        btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      };
    case 'telegram':
    case 'custom':
    default:
      return {
        Icon: Send,
        iconBox: 'bg-sky-50 text-[#0088CC] border-sky-200',
        btnClass: 'bg-[#0088CC] hover:bg-[#0073ad] text-white',
      };
  }
}

export function TelegramGateModal({
  siteSettings,
  onVerified,
  previewMode = false,
}: TelegramGateModalProps) {
  const totalSeconds = Math.max(1, Math.min(30, siteSettings.telegramGateSeconds || 5));
  const channels = useMemo(() => buildEffectiveSocialGateChannels(siteSettings), [siteSettings]);
  const gateMode = siteSettings.socialGateMode || 'all_sequence';

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [activeCountingId, setActiveCountingId] = useState<string | null>(null);
  const [waitingReturnId, setWaitingReturnId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);
  const [unlockedAll, setUnlockedAll] = useState(false);
  const [gateNotice, setGateNotice] = useState<string | null>(null);

  const visitedIdRef = useRef<string | null>(null);
  const hiddenSinceRef = useRef<number | null>(null);

  const beginCountdownFor = (channelId: string) => {
    setWaitingReturnId(null);
    setGateNotice(null);
    setActiveCountingId((prev) => {
      if (prev === channelId) return prev;
      setSecondsLeft(totalSeconds);
      return channelId;
    });
  };

  useEffect(() => {
    if (previewMode) return;

    const markLeft = () => {
      if (visitedIdRef.current && hiddenSinceRef.current === null) {
        hiddenSinceRef.current = Date.now();
      }
    };

    const handleReturned = () => {
      const targetId = visitedIdRef.current;
      const leftAt = hiddenSinceRef.current;
      if (!targetId || leftAt === null) return;
      hiddenSinceRef.current = null;
      const awayMs = Date.now() - leftAt;
      if (awayMs >= 3000) {
        beginCountdownFor(targetId);
      } else {
        visitedIdRef.current = null;
        setWaitingReturnId(null);
        setGateNotice('Please open the link, join/follow for at least 3 seconds, and then return here.');
      }
    };

    const handleVisibility = () => {
      if (!visitedIdRef.current) return;
      if (document.visibilityState === 'hidden') {
        markLeft();
        return;
      }
      if (document.visibilityState === 'visible') {
        handleReturned();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', markLeft);
    window.addEventListener('focus', handleReturned);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', markLeft);
      window.removeEventListener('focus', handleReturned);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalSeconds, previewMode]);

  useEffect(() => {
    if (previewMode || !activeCountingId) return;
    if (secondsLeft <= 0) {
      const finishedId = activeCountingId;
      setActiveCountingId(null);
      visitedIdRef.current = null;
      hiddenSinceRef.current = null;

      setCompletedIds((prev) => {
        const next = prev.includes(finishedId) ? prev : [...prev, finishedId];
        const done =
          gateMode === 'any_one'
            ? next.length >= 1
            : channels.every((c) => next.includes(c.id));
        if (done) {
          setUnlockedAll(true);
        }
        return next;
      });
      return;
    }

    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [activeCountingId, secondsLeft, channels, gateMode, previewMode]);

  useEffect(() => {
    if (previewMode || !unlockedAll) return;
    const timer = window.setTimeout(() => {
      onVerified();
    }, 550);
    return () => window.clearTimeout(timer);
  }, [unlockedAll, onVerified, previewMode]);

  const effectiveLogo = (siteSettings.loadingLogoUrl || '').trim() || siteSettings.logoUrl;
  const requiredCount = gateMode === 'any_one' ? 1 : channels.length;
  const canContinue = unlockedAll || completedIds.length >= requiredCount;

  // Next unlocked index for sequential mode
  const nextPendingIdx = channels.findIndex((c) => !completedIds.includes(c.id));

  const cardBody = (
    <div className="w-full max-w-[460px] rounded-[28px] border-2 border-amber-400/80 bg-white text-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.45)] p-5 sm:p-6 space-y-5">
      {/* Top Circular Logo & Title */}
      <div className="flex flex-col items-center text-center">
        <div className="-mt-12 mb-3 h-20 w-20 rounded-full border-4 border-amber-400 bg-white p-1 shadow-lg overflow-hidden">
          <img
            src={effectiveLogo || DEFAULT_LOGO_URL}
            alt={siteSettings.brandName}
            referrerPolicy="no-referrer"
            onError={handleLogoError}
            className="h-full w-full rounded-full object-cover"
          />
        </div>
        <h2
          id="rkx-telegram-gate-title"
          className="font-display text-xl sm:text-2xl font-extrabold text-slate-900"
        >
          Join Our Official Channels
        </h2>
        <p className="mt-1.5 text-xs sm:text-[13px] text-slate-600 leading-relaxed max-w-xs">
          {gateMode === 'all_sequence'
            ? `Join all ${channels.length} channels in sequence — automatically unlocks ${totalSeconds}s after returning from each.`
            : `Join any one platform below — unlocks automatically ${totalSeconds}s after returning.`}
        </p>

        {channels.length > 1 && (
          <div className="mt-3 flex items-center gap-2 font-mono-tabular text-[11px] font-bold text-slate-700">
            <span>
              Progress: {Math.min(completedIds.length, requiredCount)} / {requiredCount} Completed
            </span>
          </div>
        )}
      </div>

      {/* Stacked Channel Cards */}
      <div className="space-y-3">
        {channels.map((ch, idx) => {
          const isCompleted = completedIds.includes(ch.id);
          const isCounting = activeCountingId === ch.id;
          const isWaiting = waitingReturnId === ch.id;
          const isLockedInSeq =
            !previewMode &&
            gateMode === 'all_sequence' &&
            !isCompleted &&
            nextPendingIdx !== -1 &&
            idx > nextPendingIdx;
          const visual = getPlatformVisual(ch.platform);
          const Icon = visual.iconBox ? visual.Icon : Send;

          return (
            <div
              key={ch.id}
              className={`rounded-2xl border p-4 transition-all space-y-3 ${
                isCompleted
                  ? 'border-emerald-300 bg-emerald-50/70'
                  : isLockedInSeq
                    ? 'border-slate-200 bg-slate-50/70 opacity-65'
                    : 'border-slate-200 bg-white shadow-sm'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`h-12 w-12 rounded-full border flex items-center justify-center shrink-0 ${visual.iconBox}`}
                >
                  {ch.platform === 'telegram' && ch.title.toUpperCase() === 'TELEGRAM' ? (
                    <img
                      src={effectiveLogo || DEFAULT_LOGO_URL}
                      alt={ch.title}
                      onError={handleLogoError}
                      className="h-full w-full rounded-full object-cover"
                    />
                  ) : (
                    <Icon className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-slate-900 truncate">{ch.title}</p>
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Joined
                      </span>
                    ) : gateMode === 'all_sequence' ? (
                      <span className="font-mono-tabular text-[11px] font-bold text-slate-500 shrink-0">
                        Step {idx + 1}/{channels.length}
                      </span>
                    ) : null}
                  </div>
                  {ch.description && (
                    <p className="mt-0.5 text-xs text-slate-600 leading-snug">{ch.description}</p>
                  )}
                </div>
              </div>

              {isCompleted ? null : isCounting ? (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-2.5 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                    <span>Return detected! Verifying step...</span>
                    <span className="font-mono-tabular text-sm">{secondsLeft}s</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-amber-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500 transition-all duration-700"
                      style={{
                        width: `${Math.max(12, Math.round(((totalSeconds - secondsLeft) / totalSeconds) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ) : isWaiting ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] font-semibold text-amber-900">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Join on the opened page &amp; stay at least 3s before returning — {totalSeconds}s verification starts automatically on return.
                    </span>
                  </div>
                  {safeHref(ch.url) && (
                    <a
                      href={safeHref(ch.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        visitedIdRef.current = ch.id;
                        hiddenSinceRef.current = null;
                        setGateNotice(null);
                      }}
                      className={`w-full inline-flex items-center justify-center gap-2 rounded-full py-2.5 px-4 text-xs font-extrabold ${visual.btnClass}`}
                    >
                      <span>Re-open {ch.title}</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ) : isLockedInSeq ? (
                <button
                  type="button"
                  disabled
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-slate-200 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Complete Step {idx} First
                </button>
              ) : safeHref(ch.url) ? (
                <a
                  href={safeHref(ch.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (previewMode) {
                      e.preventDefault();
                      return;
                    }
                    visitedIdRef.current = ch.id;
                    hiddenSinceRef.current = null;
                    setGateNotice(null);
                    setWaitingReturnId(ch.id);
                  }}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-full py-3 px-4 text-xs sm:text-sm font-extrabold shadow-sm transition-transform active:scale-[0.99] ${visual.btnClass}`}
                >
                  <span>{ch.buttonText || 'Join Now'}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-slate-200 py-2.5 text-xs font-bold text-slate-500 cursor-not-allowed"
                >
                  <span>Link Unavailable</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {gateNotice && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 text-center">
          {gateNotice}
        </div>
      )}

      {/* Bottom Continue Button (auto-opens upon completion, or clickable once satisfied) */}
      <button
        type="button"
        disabled={!canContinue || previewMode}
        onClick={onVerified}
        className={`w-full rounded-full py-3.5 text-sm font-extrabold transition-all ${
          canContinue
            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg'
            : 'bg-amber-50 text-slate-400 border border-amber-200 cursor-not-allowed'
        }`}
      >
        {unlockedAll
          ? 'Verified! Opening Next Screen...'
          : canContinue
            ? 'Continue'
            : 'Join Required Channels Above to Continue'}
      </button>

      <p className="text-center text-[11px] font-bold tracking-[0.16em] uppercase text-slate-500">
        {siteSettings.poweredByText}
      </p>
    </div>
  );

  if (previewMode) {
    return <div className="pt-10 flex justify-center">{cardBody}</div>;
  }

  return (
    <div
      className="min-h-screen rkx-ambient-bg flex flex-col items-center justify-center px-4 pt-16 pb-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rkx-telegram-gate-title"
    >
      {cardBody}
    </div>
  );
}
