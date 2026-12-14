import { ExternalLink, Instagram, MessageCircle, Send, Youtube } from 'lucide-react';
import { safeHref } from '../lib/url';
import type { SiteSettings } from '../types/raavankingx';
import { buildEffectiveSocialGateChannels } from './TelegramGateModal';

interface SocialLinksBarProps {
  siteSettings: SiteSettings;
  compact?: boolean;
}

export function SocialLinksBar({ siteSettings, compact = false }: SocialLinksBarProps) {
  if (!siteSettings.socialSectionEnabled) {
    return null;
  }

  const baseItems = [
    ...(siteSettings.instagramUrl?.trim()
      ? [
          {
            id: 'instagram',
            label: 'Instagram',
            url: siteSettings.instagramUrl.trim(),
            platform: 'instagram' as const,
          },
        ]
      : []),
    ...(siteSettings.youtubeUrl?.trim()
      ? [
          {
            id: 'youtube',
            label: 'YouTube',
            url: siteSettings.youtubeUrl.trim(),
            platform: 'youtube' as const,
          },
        ]
      : []),
    ...(siteSettings.whatsappUrl?.trim()
      ? [
          {
            id: 'whatsapp',
            label: 'WhatsApp',
            url: siteSettings.whatsappUrl.trim(),
            platform: 'whatsapp' as const,
          },
        ]
      : []),
    ...(siteSettings.telegramEnabled && siteSettings.telegramUrl?.trim()
      ? [
          {
            id: 'telegram',
            label: siteSettings.telegramChannelName || 'Telegram',
            url: siteSettings.telegramUrl.trim(),
            platform: 'telegram' as const,
          },
        ]
      : []),
    ...buildEffectiveSocialGateChannels(siteSettings).map((ch) => ({
      id: ch.id,
      label: ch.title,
      url: ch.url.trim(),
      platform: ch.platform,
    })),
  ];

  // Deduplicate by validated safe URL while preserving all unique social channels added in Admin Panel
  const items = baseItems
    .map((item) => ({ ...item, url: safeHref(item.url) || '' }))
    .filter((item, idx, arr) => Boolean(item.url) && arr.findIndex((x) => x.url === item.url) === idx)
    .map((item) => {
      switch (item.platform) {
        case 'instagram':
          return {
            ...item,
            icon: Instagram,
            bgClass:
              'bg-gradient-to-r from-[#F58529]/15 via-[#DD2A7B]/15 to-[#8134AF]/15 border-pink-500/35 hover:border-pink-400 text-pink-600 dark:text-pink-400',
          };
        case 'youtube':
          return {
            ...item,
            icon: Youtube,
            bgClass: 'bg-red-500/10 border-red-500/35 hover:border-red-500 text-red-600 dark:text-red-400',
          };
        case 'whatsapp':
          return {
            ...item,
            icon: MessageCircle,
            bgClass:
              'bg-emerald-500/10 border-emerald-500/35 hover:border-emerald-500 text-emerald-600 dark:text-emerald-400',
          };
        default:
          return {
            ...item,
            icon: Send,
            bgClass: 'bg-sky-500/10 border-sky-500/35 hover:border-sky-500 text-sky-600 dark:text-sky-400',
          };
      }
    });

  if (items.length === 0) {
    return null;
  }

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-transform hover:-translate-y-0.5 whitespace-nowrap shrink-0 ${item.bgClass}`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </a>
          );
        })}
      </div>
    );
  }

  return (
    <section className="rounded-[24px] border rkx-border rkx-card p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="font-display text-base sm:text-lg font-bold rkx-text-primary">
            Official Social &amp; Community Channels
          </h3>
          <p className="text-xs rkx-text-muted">
            Follow {siteSettings.brandName} for daily PDF notes, exam alerts, and new mock updates.
          </p>
        </div>
        <span className="text-xs font-semibold rkx-text-brand-accent">
          {items.length} Active {items.length === 1 ? 'Channel' : 'Channels'}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.id}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`flex items-center justify-between gap-2.5 rounded-2xl border px-4 py-3.5 transition-all hover:-translate-y-0.5 ${item.bgClass}`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-black/10 dark:bg-black/25 flex items-center justify-center shrink-0">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold rkx-text-primary truncate">{item.label}</p>
                  <p className="text-[11px] opacity-80 truncate">Join Now</p>
                </div>
              </div>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
            </a>
          );
        })}
      </div>
    </section>
  );
}
