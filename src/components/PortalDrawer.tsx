import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Code2,
  ExternalLink,
  History,
  Instagram,
  Layers,
  Megaphone,
  MessageCircle,
  Moon,
  Palette,
  Send,
  Share2,
  Sparkles,
  Sun,
  Type,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import { DEFAULT_LOGO_URL, handleLogoError, safeHref } from '../lib/url';
import type {
  SiteFontFamily,
  SiteSettings,
  SiteTextAccent,
  SiteThemeMode,
} from '../types/raavankingx';

export type PortalFontScale = 'compact' | 'normal' | 'large';
type DrawerSectionId = 'menu' | 'study' | 'theme' | 'fonts' | 'announcement' | 'social' | 'owner';

interface PortalDrawerProps {
  open: boolean;
  onClose: () => void;
  siteSettings: SiteSettings;
  themeMode: SiteThemeMode;
  textAccent: SiteTextAccent;
  fontFamily: SiteFontFamily;
  fontScale: PortalFontScale;
  onChangeTheme: (mode: SiteThemeMode) => void;
  onToggleAccent: (accent: SiteTextAccent) => void;
  onChangeFontFamily: (font: SiteFontFamily) => void;
  onChangeFontScale: (scale: PortalFontScale) => void;
  onOpenAnnouncement?: () => void;
  activeTab?: 'library' | 'smart_mix' | 'history' | 'notes';
  onSelectTab?: (tab: 'library' | 'smart_mix' | 'history' | 'notes') => void;
}

const FONT_OPTIONS: Array<{ id: SiteFontFamily; label: string; sample: string }> = [
  { id: 'modern', label: 'Modern (Outfit)', sample: 'Abc 123' },
  { id: 'editorial', label: 'Serif (Playfair)', sample: 'Abc 123' },
  { id: 'condensed', label: 'Bold (Oswald)', sample: 'Abc 123' },
  { id: 'clean', label: 'Clean (DM Sans)', sample: 'Abc 123' },
  { id: 'mono', label: 'Mono (JetBrains)', sample: 'Abc 123' },
];

export function PortalDrawer({
  open,
  onClose,
  siteSettings,
  themeMode,
  textAccent,
  fontFamily,
  fontScale,
  onChangeTheme,
  onToggleAccent,
  onChangeFontFamily,
  onChangeFontScale,
  onOpenAnnouncement,
  activeTab,
  onSelectTab,
}: PortalDrawerProps) {
  const [section, setSection] = useState<DrawerSectionId>('menu');

  useEffect(() => {
    if (!open) {
      setSection('menu');
    }
  }, [open]);

  if (!open) return null;

  const socialItems = [
    ...(siteSettings.instagramUrl
      ? [
          {
            id: 'ig',
            label: 'Instagram',
            url: siteSettings.instagramUrl,
            icon: Instagram,
            chipClass: 'border-pink-500/35 bg-pink-500/10 text-pink-600 dark:text-pink-400',
          },
        ]
      : []),
    ...(siteSettings.youtubeUrl
      ? [
          {
            id: 'yt',
            label: 'YouTube',
            url: siteSettings.youtubeUrl,
            icon: Youtube,
            chipClass: 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400',
          },
        ]
      : []),
    ...(siteSettings.whatsappUrl
      ? [
          {
            id: 'wa',
            label: 'WhatsApp',
            url: siteSettings.whatsappUrl,
            icon: MessageCircle,
            chipClass: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
          },
        ]
      : []),
    ...(siteSettings.telegramEnabled && siteSettings.telegramUrl
      ? [
          {
            id: 'tg',
            label: siteSettings.telegramChannelName || 'Telegram',
            url: siteSettings.telegramUrl,
            icon: Send,
            chipClass: 'border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-400',
          },
        ]
      : []),
    ...(Array.isArray(siteSettings.socialGateChannels)
      ? siteSettings.socialGateChannels
          .filter((c) => c.enabled && c.url)
          .map((c) => ({
            id: c.id,
            label: c.title,
            url: c.url,
            icon:
              c.platform === 'youtube'
                ? Youtube
                : c.platform === 'instagram'
                  ? Instagram
                  : c.platform === 'whatsapp'
                    ? MessageCircle
                    : Send,
            chipClass:
              c.platform === 'youtube'
                ? 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400'
                : c.platform === 'instagram'
                  ? 'border-pink-500/35 bg-pink-500/10 text-pink-600 dark:text-pink-400'
                  : c.platform === 'whatsapp'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-sky-500/35 bg-sky-500/10 text-sky-600 dark:text-sky-400',
          }))
      : []),
  ].filter(
    (item, idx, arr) => arr.findIndex((x) => x.url.trim() === item.url.trim()) === idx
  );

  const ownerAvatar = (siteSettings.ownerPhotoUrl || '').trim() || siteSettings.logoUrl;
  const ownerName = (siteSettings.ownerName || '').trim() || siteSettings.brandName;
  const ownerRole = (siteSettings.ownerRole || '').trim() || 'Developer & Creator';
  const ownerBio =
    (siteSettings.ownerBio || '').trim() ||
    `Official exam preparation & mock test dashboard powered by ${siteSettings.brandName}.`;

  const MENU_SECTIONS: Array<{
    id: Exclude<DrawerSectionId, 'menu'>;
    title: string;
    subtitle: string;
    icon: typeof Palette;
    badge?: string;
    accentClass: string;
  }> = [
    ...(onSelectTab
      ? [
          {
            id: 'study' as const,
            title: 'Study Sections',
            subtitle: 'Books Bank, Smart Mix, My Stats & Notes',
            icon: BookOpen,
            accentClass: 'bg-cyan-500/15 text-cyan-500',
          },
        ]
      : []),
    {
      id: 'theme',
      title: 'Theme & Text Colors',
      subtitle: 'Red & White, White, Black & Text Colors',
      icon: Palette,
      accentClass: 'bg-rose-500/15 text-rose-500',
    },
    {
      id: 'fonts',
      title: 'Font Style & Size',
      subtitle: '5 Font Families + Text Size (A- / A / A+)',
      icon: Type,
      accentClass: 'bg-orange-500/15 text-orange-500',
    },
    {
      id: 'announcement',
      title: 'Announcements & Updates',
      subtitle: siteSettings.announcementTitle || 'Latest Notices & Alerts',
      icon: Megaphone,
      badge: siteSettings.announcementEnabled ? 'LIVE' : undefined,
      accentClass: 'bg-amber-500/15 text-amber-500',
    },
    {
      id: 'social',
      title: 'Social Media Links',
      subtitle: `${socialItems.length} Official Channel${socialItems.length === 1 ? '' : 's'} Connected`,
      icon: Share2,
      accentClass: 'bg-sky-500/15 text-sky-500',
    },
    {
      id: 'owner',
      title: 'About Owner / Developer',
      subtitle: `${ownerName} · ${ownerRole}`,
      icon: Code2,
      accentClass: 'bg-purple-500/15 text-purple-500',
    },
  ];

  const sectionMeta = MENU_SECTIONS.find((m) => m.id === section);

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Portal Menu Dashboard">
      {/* Backdrop */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close dashboard menu"
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
      />

      {/* Slide-out Panel */}
      <aside className="relative z-10 w-full max-w-[360px] h-full rkx-card-flat border-r rkx-border shadow-2xl flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b rkx-border rkx-header-bar flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {section !== 'menu' ? (
              <button
                type="button"
                onClick={() => setSection('menu')}
                aria-label="Back to dashboard sections"
                className="h-9 w-9 rounded-xl border rkx-border rkx-surface-2 flex items-center justify-center rkx-text-primary hover:opacity-85 shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <img
                src={siteSettings.logoUrl || DEFAULT_LOGO_URL}
                alt={siteSettings.brandName}
                referrerPolicy="no-referrer"
                onError={handleLogoError}
                className="h-9 w-9 rounded-xl object-cover border rkx-border shrink-0"
              />
            )}
            <div className="min-w-0">
              <p className="font-display text-base font-extrabold rkx-text-primary truncate">
                {section === 'menu' ? `${siteSettings.brandName} Dashboard` : sectionMeta?.title}
              </p>
              <p className="text-[11px] rkx-text-muted truncate">
                {section === 'menu' ? 'Tap any section below to open' : 'Dashboard Section'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="h-9 w-9 rounded-xl border rkx-border rkx-surface-2 flex items-center justify-center rkx-text-primary hover:opacity-85 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {/* SECTION 0: SEPARATE CLICKABLE MENU LIST */}
          {section === 'menu' && (
            <div className="space-y-2.5">
              {MENU_SECTIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className="w-full flex items-center gap-3.5 rounded-2xl border rkx-border rkx-surface p-3.5 text-left hover:border-cyan-500/45 transition-all group"
                  >
                    <div
                      className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${item.accentClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-display text-sm font-extrabold rkx-text-primary truncate">
                          {item.title}
                        </p>
                        {item.badge && (
                          <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white tracking-wider">
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] rkx-text-muted truncate mt-0.5">{item.subtitle}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 rkx-text-muted group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {/* SECTION 1: STUDY NAVIGATION */}
          {section === 'study' && onSelectTab && (
            <div className="space-y-3">
              <p className="text-xs rkx-text-muted">
                Quickly jump to any exam preparation area inside {siteSettings.brandName}:
              </p>
              <div className="space-y-2">
                {[
                  { id: 'library' as const, label: 'Books Question Bank', desc: 'All chapters & mock sets', icon: BookOpen },
                  { id: 'smart_mix' as const, label: 'Smart Mix Builder', desc: 'Custom multi-book mixed test', icon: Zap },
                  { id: 'history' as const, label: 'My Attempt Stats', desc: 'Score & accuracy history', icon: History },
                  { id: 'notes' as const, label: 'Study Notes', desc: 'Quick formulas & revisions', icon: Layers },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectTab(item.id);
                        onClose();
                      }}
                      className={`w-full flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                        active
                          ? 'rkx-cta-primary border-transparent'
                          : 'rkx-border rkx-surface rkx-text-primary hover:opacity-90'
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{item.label}</p>
                        <p className={`text-[11px] truncate ${active ? 'opacity-90' : 'rkx-text-muted'}`}>
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 2: THEME & TEXT COLORS */}
          {section === 'theme' && (
            <div className="space-y-6">
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider rkx-text-muted">
                  Background Theme
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { id: 'red_white' as const, label: 'Red & White', icon: Sparkles, swatch: 'bg-gradient-to-r from-red-600 to-white' },
                    { id: 'white' as const, label: 'Crisp White', icon: Sun, swatch: 'bg-white' },
                    { id: 'black' as const, label: 'Pure Black', icon: Moon, swatch: 'bg-black' },
                    { id: 'obsidian' as const, label: 'Obsidian', icon: Sparkles, swatch: 'bg-[#0D1326]' },
                  ].map((m) => {
                    const active = themeMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeTheme(m.id)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition-all ${
                          active
                            ? 'rkx-cta-primary border-transparent shadow-sm'
                            : 'rkx-border rkx-surface rkx-text-primary hover:opacity-90'
                        }`}
                      >
                        <span className={`h-3.5 w-3.5 rounded-full border border-slate-400/50 shrink-0 ${m.swatch}`} />
                        <span className="truncate">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider rkx-text-muted">
                  Text Color
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      ['default', 'Default', 'bg-slate-400'],
                      ['orange', 'Orange Text', 'bg-orange-500'],
                      ['red', 'Red Text', 'bg-red-600'],
                      ['white', 'White Text', 'bg-white'],
                    ] as const
                  ).map(([id, label, dot]) => {
                    const active = textAccent === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onToggleAccent(id)}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-3 text-xs font-bold transition-all ${
                          active
                            ? 'rkx-cta-reversed border-transparent shadow-sm'
                            : 'rkx-border rkx-surface rkx-text-primary hover:opacity-90'
                        }`}
                      >
                        <span className={`h-3 w-3 rounded-full border border-slate-400/40 shrink-0 ${dot}`} />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: FONT STYLE & TEXT SIZE */}
          {section === 'fonts' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider rkx-text-muted">
                  Select Font Family
                </p>
                {FONT_OPTIONS.map((f) => {
                  const active = fontFamily === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeFontFamily(f.id)}
                      className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-3 text-xs font-bold transition-all ${
                        active
                          ? 'rkx-cta-primary border-transparent'
                          : 'rkx-border rkx-surface rkx-text-primary hover:opacity-90'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="opacity-80 text-[11px]">{f.sample}</span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider rkx-text-muted">
                  Text Reading Size
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['compact', 'A- Small'],
                      ['normal', 'A Normal'],
                      ['large', 'A+ Large'],
                    ] as const
                  ).map(([sz, label]) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onChangeFontScale(sz)}
                      className={`rounded-xl border py-2.5 text-xs font-bold transition-all ${
                        fontScale === sz
                          ? 'rkx-cta-primary border-transparent'
                          : 'rkx-border rkx-surface rkx-text-muted'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: ANNOUNCEMENTS */}
          {section === 'announcement' && (
            <div className="space-y-4">
              <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                {siteSettings.announcementImageUrl && (
                  <img
                    src={siteSettings.announcementImageUrl}
                    alt={siteSettings.announcementTitle || 'Announcement'}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-44 object-cover rounded-xl border rkx-border"
                  />
                )}
                <div className="flex items-center gap-2">
                  <Megaphone className="h-4 w-4 rkx-text-brand-accent shrink-0" />
                  <h4 className="font-display text-base font-extrabold rkx-text-primary">
                    {siteSettings.announcementTitle || 'Latest Announcement'}
                  </h4>
                </div>
                <p className="text-xs rkx-text-muted leading-relaxed whitespace-pre-line">
                  {siteSettings.announcementBody || 'No announcement message published right now.'}
                </p>
              </div>

              {onOpenAnnouncement && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAnnouncement();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl rkx-cta-primary py-3 px-4 text-xs font-extrabold uppercase tracking-wider"
                >
                  <Megaphone className="h-4 w-4" />
                  Open Full Announcement Popup
                </button>
              )}
            </div>
          )}

          {/* SECTION 5: SOCIAL MEDIA LINKS */}
          {section === 'social' && (
            <div className="space-y-3">
              <p className="text-xs rkx-text-muted">
                Join our official channels for daily PDFs, test updates, and announcements:
              </p>
              {socialItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed rkx-border rkx-surface p-6 text-center text-xs rkx-text-muted">
                  No social links configured yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {socialItems.map((s) => {
                    const href = safeHref(s.url);
                    if (!href) return null;
                    const Icon = s.icon;
                    return (
                      <a
                        key={s.id}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold transition-transform hover:-translate-y-0.5 ${s.chipClass}`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{s.label}</span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-75" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 6: ABOUT OWNER / DEVELOPER */}
          {section === 'owner' && (
            <div className="space-y-4">
              <div className="rounded-2xl border rkx-border rkx-surface p-5 text-center space-y-3">
                <img
                  src={ownerAvatar || DEFAULT_LOGO_URL}
                  alt={ownerName}
                  referrerPolicy="no-referrer"
                  onError={handleLogoError}
                  className="mx-auto h-24 w-24 rounded-3xl object-cover border-2 border-red-500/60 shadow-lg"
                />
                <div>
                  <h4 className="font-display text-lg font-extrabold rkx-text-primary">
                    {ownerName}
                  </h4>
                  <p className="text-xs font-bold rkx-text-accent mt-0.5">{ownerRole}</p>
                </div>
                <p className="text-xs rkx-text-muted leading-relaxed text-left bg-black/5 dark:bg-white/5 rounded-xl p-3.5 border rkx-border">
                  {ownerBio}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Always Visible Compact Footer with Logo + Powered By */}
        <div className="px-4 py-3 border-t rkx-border rkx-surface flex items-center justify-center gap-2 shrink-0">
          <img
            src={siteSettings.logoUrl || DEFAULT_LOGO_URL}
            alt={siteSettings.brandName}
            referrerPolicy="no-referrer"
            onError={handleLogoError}
            className="h-5 w-5 rounded-md object-cover border rkx-border shrink-0"
          />
          <p className="text-[11px] font-extrabold tracking-[0.14em] uppercase rkx-text-brand-accent truncate">
            {siteSettings.poweredByText}
          </p>
        </div>
      </aside>
    </div>
  );
}
