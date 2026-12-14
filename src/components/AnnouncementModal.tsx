import { BellRing, Megaphone, Send, Sparkles, X } from 'lucide-react';
import { safeHref } from '../lib/url';
import type { SiteSettings } from '../types/raavankingx';

interface AnnouncementModalProps {
  siteSettings: SiteSettings;
  open: boolean;
  onClose: () => void;
}

export function AnnouncementModal({ siteSettings, open, onClose }: AnnouncementModalProps) {
  if (!open || (!siteSettings.announcementEnabled && !siteSettings.telegramEnabled)) {
    return null;
  }

  const style = siteSettings.announcementStyle || 'cyan';
  const blink = Boolean(siteSettings.announcementBlink);

  const styleConfig =
    style === 'urgent'
      ? {
          blinkClass: 'rkx-blink-urgent',
          borderClass: 'border-rose-500/60',
          iconWrap: 'bg-rose-500/15 border-rose-400/40 text-rose-400',
          badgeClass: 'bg-rose-500/20 text-rose-400 border-rose-400/40',
          badgeText: 'URGENT NOTICE',
        }
      : style === 'gold'
        ? {
            blinkClass: 'rkx-blink-gold',
            borderClass: 'border-amber-400/60',
            iconWrap: 'bg-amber-500/15 border-amber-400/40 text-amber-400',
            badgeClass: 'bg-amber-500/20 text-amber-400 border-amber-400/40',
            badgeText: 'VIP NOTICE',
          }
        : {
            blinkClass: 'rkx-blink-cyan',
            borderClass: 'border-cyan-400/50',
            iconWrap: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-400',
            badgeClass: 'bg-cyan-500/20 text-cyan-400 border-cyan-400/40',
            badgeText: 'LIVE UPDATE',
          };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rkx-announcement-title"
    >
      <div
        className={`relative w-full max-w-lg rounded-[26px] border-2 rkx-card-flat overflow-hidden shadow-[0_28px_90px_rgba(0,0,0,0.85)] ${
          blink ? styleConfig.blinkClass : styleConfig.borderClass
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close announcement"
          className="absolute right-3.5 top-3.5 z-10 rounded-xl rkx-surface border rkx-border p-2 rkx-text-muted hover:rkx-text-primary transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        {siteSettings.announcementImageUrl && (
          <div className="relative rkx-surface border-b rkx-border">
            <img
              src={siteSettings.announcementImageUrl}
              alt={siteSettings.announcementTitle || 'Announcement'}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-full max-h-56 object-cover"
            />
          </div>
        )}

        <div className="p-6 sm:p-7">
          <div className="flex items-start gap-3.5 pr-8">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl border shrink-0 ${styleConfig.iconWrap} ${
                blink ? 'rkx-blink-badge' : ''
              }`}
            >
              {blink ? <BellRing className="h-5 w-5" /> : <Megaphone className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                    styleConfig.badgeClass
                  } ${blink ? 'rkx-blink-badge' : ''}`}
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  {styleConfig.badgeText}
                </span>
                <span className="text-[11px] font-semibold rkx-text-muted">
                  {siteSettings.brandName}
                </span>
              </div>
              <h2 id="rkx-announcement-title" className="font-display text-lg sm:text-xl font-bold rkx-text-primary leading-snug">
                {siteSettings.announcementTitle || 'Important Portal Update'}
              </h2>
            </div>
          </div>

          {siteSettings.announcementEnabled && siteSettings.announcementBody && (
            <div className="mt-4 rounded-2xl border rkx-surface p-4 text-sm rkx-text-primary whitespace-pre-line leading-relaxed max-h-52 overflow-y-auto">
              {siteSettings.announcementBody}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t rkx-border">
            {siteSettings.telegramEnabled && safeHref(siteSettings.telegramUrl) ? (
              <a
                href={safeHref(siteSettings.telegramUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl rkx-cta-primary px-5 py-2.5 text-sm font-bold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                Join {siteSettings.telegramChannelName || 'Telegram'}
              </a>
            ) : (
              <span className="text-xs rkx-text-muted">{siteSettings.poweredByText}</span>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border rkx-border rkx-surface-2 px-5 py-2.5 text-sm font-semibold rkx-text-primary hover:opacity-90 transition-opacity"
            >
              Got It
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
