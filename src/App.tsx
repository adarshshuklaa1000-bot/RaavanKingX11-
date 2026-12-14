import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, getDocFromServer } from 'firebase/firestore';
import { AnimatePresence } from 'motion/react';
import { ActivationPage } from './components/ActivationPage';
import { AdminPanel } from './components/AdminPanel';
import { AnnouncementModal } from './components/AnnouncementModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExamPortal } from './components/ExamPortal';
import { IntermediateVerifyPage } from './components/IntermediateVerifyPage';
import { LoadingScreen } from './components/LoadingScreen';
import { MaintenanceScreen } from './components/MaintenanceScreen';
import type { PortalFontScale } from './components/PortalDrawer';
import { TelegramGateModal, buildEffectiveSocialGateChannels } from './components/TelegramGateModal';
import { getOrCreateDeviceId } from './lib/device';
import { auth, db, getAppCheckHeaders, testFirestoreConnection } from './lib/firebase';
import type {
  DeviceActivationInfo,
  HomeBannerSlide,
  KeySettings,
  SiteFontFamily,
  SiteLoadingAnimation,
  SiteSettings,
  SiteTextAccent,
  SiteThemeMode,
  SocialGateChannel,
} from './types/raavankingx';

const SOCIAL_GATE_STORAGE_KEY = 'rkx_social_gate_v2';
const BOOT_CACHE_KEY = 'rkx_boot_cache_v1';
const USER_THEME_KEY = 'rkx_user_theme_mode';
const USER_ACCENT_KEY = 'rkx_user_text_accent';
const USER_FONT_KEY = 'rkx_user_font_family';
const USER_SCALE_KEY = 'rkx_user_font_scale';

function normalizeLoadingAnimation(val: unknown): SiteLoadingAnimation {
  return val === 'pulse' || val === 'flip3d' || val === 'float' || val === 'radar' || val === 'none'
    ? val
    : 'orbit';
}

function normalizeLoadingDuration(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(15, Math.floor(n));
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  brandName: 'RaavanKingX',
  poweredByText: 'Powered by RaavanKingX',
  logoUrl: '/assets/raavankingx-logo.jpg',
  loadingLogoUrl: '',
  loadingAnimation: 'orbit',
  loadingDurationSeconds: 1,
  activationPhotoUrl: '',
  themeMode: 'obsidian',
  textAccent: 'default',
  fontFamily: 'modern',
  homeBannerUrl: '',
  homeBannerTitle: '',
  homeBanners: [],
  websiteOpen: true,
  maintenanceTitle: 'Portal Temporarily Closed by Administrator',
  maintenanceMessage:
    'RaavanKingX Study & Mock Test Portal is currently paused for maintenance. Join our Telegram channel for updates.',
  announcementEnabled: true,
  announcementTitle: 'SSC & Railway 2026 Full Mock Series Live',
  announcementBody:
    'Chapter-wise PYQ compendiums, Black Book vocabulary decks, and timed CBT mock tests are unlocked upon activation.',
  announcementImageUrl: '',
  announcementBlink: true,
  announcementStyle: 'cyan',
  announcementPublishedAt: '',
  telegramEnabled: true,
  telegramGateEnabled: true,
  telegramGateSeconds: 5,
  telegramChannelName: 'RaavanKingX Official',
  telegramUrl: 'https://t.me/raavankingx',
  socialGateMode: 'all_sequence',
  socialGateChannels: [],
  socialSectionEnabled: true,
  instagramUrl: '',
  youtubeUrl: '',
  whatsappUrl: '',
  ownerName: 'RaavanKingX',
  ownerRole: 'Founder & Lead Developer',
  ownerBio: 'Building next-gen study compendiums and authentic CBT exam simulators for competitive aspirants.',
  ownerPhotoUrl: '',
};

const DEFAULT_KEY_SETTINGS: KeySettings = {
  arolinksEnabled: true,
  keyGenerationEnabled: true,
  keyVerificationRequired: true,
  botProtectionEnabled: true,
  adPageCount: 2,
  defaultDurationDays: 7,
  customDurationDays: 14,
  singleDeviceBinding: true,
  maxActivationsPerKey: 1,
};

type AppView = 'auto' | 'admin' | 'verify_step';

function resolveViewFromLocation(): AppView {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const viewParam = (params.get('view') || params.get('page') || '').toLowerCase();

  if (
    path.startsWith('/verify-step') ||
    hash.startsWith('#/verify-step') ||
    hash === '#verify-step' ||
    viewParam === 'verify-step'
  ) {
    return 'verify_step';
  }
  if (
    path.startsWith('/admin') ||
    hash.startsWith('#/admin') ||
    hash === '#admin' ||
    viewParam === 'admin' ||
    params.has('admin')
  ) {
    return 'admin';
  }
  return 'auto';
}

function normalizeBanners(raw: unknown): HomeBannerSlide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
    .slice(0, 7)
    .map((b, idx): HomeBannerSlide => {
      const styleVal: HomeBannerSlide['textStyle'] =
        b.textStyle === 'red_white' ||
        b.textStyle === 'orange' ||
        b.textStyle === 'gold' ||
        b.textStyle === 'white'
          ? b.textStyle
          : 'white';
      const posVal: HomeBannerSlide['textPosition'] =
        b.textPosition === 'center' ? 'center' : 'bottom';
      return {
        id: typeof b.id === 'string' && b.id ? b.id : `banner_${idx + 1}`,
        imageUrl: typeof b.imageUrl === 'string' ? b.imageUrl : '',
        title: typeof b.title === 'string' ? b.title : '',
        subtitle: typeof b.subtitle === 'string' ? b.subtitle : '',
        textStyle: styleVal,
        textPosition: posVal,
        linkUrl: typeof b.linkUrl === 'string' ? b.linkUrl : '',
      };
    })
    .filter((b) => Boolean(b.imageUrl));
}

function normalizeSocialChannels(raw: unknown): SocialGateChannel[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 10)
    .map((c, idx): SocialGateChannel => {
      const platformVal: SocialGateChannel['platform'] =
        c.platform === 'telegram' ||
        c.platform === 'youtube' ||
        c.platform === 'instagram' ||
        c.platform === 'whatsapp'
          ? c.platform
          : 'custom';
      return {
        id: typeof c.id === 'string' && c.id ? c.id : `social_${idx + 1}`,
        platform: platformVal,
        title: typeof c.title === 'string' ? c.title : `Channel ${idx + 1}`,
        description: typeof c.description === 'string' ? c.description : '',
        buttonText: typeof c.buttonText === 'string' ? c.buttonText : 'Join Now',
        url: typeof c.url === 'string' ? c.url : '',
        enabled: typeof c.enabled === 'boolean' ? c.enabled : true,
      };
    })
    .filter((c) => Boolean(c.url));
}

function computeGateSignature(site: SiteSettings): string {
  const channels = buildEffectiveSocialGateChannels(site);
  const urls = channels.map((c) => c.url.trim()).join('|');
  return `${site.socialGateMode || 'all_sequence'}::${urls}`;
}

function RaavanKingXApp() {
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    try {
      const raw = localStorage.getItem(BOOT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SiteSettings>;
        return {
          ...DEFAULT_SITE_SETTINGS,
          ...(typeof parsed.brandName === 'string' && parsed.brandName ? { brandName: parsed.brandName } : {}),
          ...(typeof parsed.poweredByText === 'string' && parsed.poweredByText ? { poweredByText: parsed.poweredByText } : {}),
          ...(typeof parsed.logoUrl === 'string' && parsed.logoUrl ? { logoUrl: parsed.logoUrl } : {}),
          ...(typeof parsed.loadingLogoUrl === 'string' ? { loadingLogoUrl: parsed.loadingLogoUrl } : {}),
          loadingAnimation: normalizeLoadingAnimation(parsed.loadingAnimation),
          loadingDurationSeconds: normalizeLoadingDuration(parsed.loadingDurationSeconds),
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SITE_SETTINGS;
  });
  const [keySettings, setKeySettings] = useState<KeySettings>(DEFAULT_KEY_SETTINGS);
  const [deviceStatus, setDeviceStatus] = useState<DeviceActivationInfo>({
    activated: false,
    activation: null,
  });

  const [bootLoading, setBootLoading] = useState(true);
  const [forceActivationGate, setForceActivationGate] = useState(false);
  const [announcementOpen, setAnnouncementOpen] = useState(false);

  const [userThemeOverride, setUserThemeOverride] = useState<SiteThemeMode | null>(() => {
    try {
      const saved = localStorage.getItem(USER_THEME_KEY);
      return saved === 'obsidian' || saved === 'white' || saved === 'black' || saved === 'red_white'
        ? saved
        : null;
    } catch {
      return null;
    }
  });
  const [userAccentOverride, setUserAccentOverride] = useState<SiteTextAccent | null>(() => {
    try {
      const saved = localStorage.getItem(USER_ACCENT_KEY);
      return saved === 'default' || saved === 'orange' || saved === 'red' || saved === 'white'
        ? saved
        : null;
    } catch {
      return null;
    }
  });
  const [userFontOverride, setUserFontOverride] = useState<SiteFontFamily | null>(() => {
    try {
      const saved = localStorage.getItem(USER_FONT_KEY);
      return saved === 'modern' ||
        saved === 'editorial' ||
        saved === 'condensed' ||
        saved === 'clean' ||
        saved === 'mono'
        ? saved
        : null;
    } catch {
      return null;
    }
  });
  const [userFontScale, setUserFontScale] = useState<PortalFontScale>(() => {
    try {
      const saved = localStorage.getItem(USER_SCALE_KEY);
      return saved === 'compact' || saved === 'normal' || saved === 'large' ? saved : 'normal';
    } catch {
      return 'normal';
    }
  });

  const [verifiedGateSig, setVerifiedGateSig] = useState<string>(() => {
    try {
      return localStorage.getItem(SOCIAL_GATE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  const [view, setView] = useState<AppView>(() => resolveViewFromLocation());

  const activeThemeMode: SiteThemeMode = userThemeOverride ?? siteSettings.themeMode ?? 'obsidian';
  const activeTextAccent: SiteTextAccent = userAccentOverride ?? siteSettings.textAccent ?? 'default';
  const activeFontFamily: SiteFontFamily = userFontOverride ?? siteSettings.fontFamily ?? 'modern';

  useEffect(() => {
    document.documentElement.setAttribute('data-rkx-theme', activeThemeMode);
    document.documentElement.setAttribute('data-rkx-accent', activeTextAccent);
    document.documentElement.setAttribute('data-rkx-font', activeFontFamily);
    document.documentElement.setAttribute('data-rkx-scale', userFontScale);
    if (activeThemeMode === 'white' || activeThemeMode === 'red_white') {
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
    }
  }, [activeThemeMode, activeTextAccent, activeFontFamily, userFontScale]);

  const handleChangeTheme = useCallback((mode: SiteThemeMode) => {
    setUserThemeOverride(mode);
    try {
      localStorage.setItem(USER_THEME_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleAccent = useCallback((accent: SiteTextAccent) => {
    setUserAccentOverride(accent);
    try {
      localStorage.setItem(USER_ACCENT_KEY, accent);
    } catch {
      // ignore
    }
  }, []);

  const handleChangeFontFamily = useCallback((font: SiteFontFamily) => {
    setUserFontOverride(font);
    try {
      localStorage.setItem(USER_FONT_KEY, font);
    } catch {
      // ignore
    }
  }, []);

  const handleChangeFontScale = useCallback((scale: PortalFontScale) => {
    setUserFontScale(scale);
    try {
      localStorage.setItem(USER_SCALE_KEY, scale);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const syncView = () => setView(resolveViewFromLocation());
    window.addEventListener('popstate', syncView);
    window.addEventListener('hashchange', syncView);
    return () => {
      window.removeEventListener('popstate', syncView);
      window.removeEventListener('hashchange', syncView);
    };
  }, []);

  const loadConfigAndStatus = useCallback(async (): Promise<SiteSettings | null> => {
    try {
      const appCheckHeaders = await getAppCheckHeaders();
      const [serverRes, fsSiteSnap, fsKeySnap] = await Promise.all([
        fetch(`/api/public/config?deviceId=${encodeURIComponent(deviceId)}`, {
          headers: appCheckHeaders,
          cache: 'no-store',
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        getDocFromServer(doc(db, 'siteSettings', 'main'))
          .catch(() => getDoc(doc(db, 'siteSettings', 'main')).catch(() => null)),
        getDocFromServer(doc(db, 'keySettings', 'main'))
          .catch(() => getDoc(doc(db, 'keySettings', 'main')).catch(() => null)),
      ]);

      let mergedSite = { ...DEFAULT_SITE_SETTINGS };
      if (serverRes?.siteSettings) {
        mergedSite = {
          ...mergedSite,
          ...serverRes.siteSettings,
          loadingAnimation: normalizeLoadingAnimation(serverRes.siteSettings.loadingAnimation),
          loadingDurationSeconds: normalizeLoadingDuration(serverRes.siteSettings.loadingDurationSeconds),
          homeBanners: normalizeBanners(serverRes.siteSettings.homeBanners),
          socialGateChannels: normalizeSocialChannels(serverRes.siteSettings.socialGateChannels),
        };
      }
      if (fsSiteSnap?.exists()) {
        const d = fsSiteSnap.data();
        const fsBanners = normalizeBanners(d.homeBanners);
        const fsChannels = normalizeSocialChannels(d.socialGateChannels);
        mergedSite = {
          ...mergedSite,
          brandName: d.brandName || mergedSite.brandName,
          poweredByText: d.poweredByText || mergedSite.poweredByText,
          logoUrl: d.logoUrl || mergedSite.logoUrl,
          loadingLogoUrl: d.loadingLogoUrl ?? mergedSite.loadingLogoUrl,
          loadingAnimation: d.loadingAnimation
            ? normalizeLoadingAnimation(d.loadingAnimation)
            : normalizeLoadingAnimation(mergedSite.loadingAnimation),
          loadingDurationSeconds:
            d.loadingDurationSeconds !== undefined
              ? normalizeLoadingDuration(d.loadingDurationSeconds)
              : normalizeLoadingDuration(mergedSite.loadingDurationSeconds),
          activationPhotoUrl: d.activationPhotoUrl ?? mergedSite.activationPhotoUrl,
          themeMode:
            d.themeMode === 'white' ||
            d.themeMode === 'black' ||
            d.themeMode === 'obsidian' ||
            d.themeMode === 'red_white'
              ? d.themeMode
              : mergedSite.themeMode,
          textAccent:
            d.textAccent === 'orange' ||
            d.textAccent === 'red' ||
            d.textAccent === 'white' ||
            d.textAccent === 'default'
              ? d.textAccent
              : mergedSite.textAccent,
          fontFamily:
            d.fontFamily === 'editorial' ||
            d.fontFamily === 'condensed' ||
            d.fontFamily === 'clean' ||
            d.fontFamily === 'mono' ||
            d.fontFamily === 'modern'
              ? d.fontFamily
              : mergedSite.fontFamily,
          homeBannerUrl: d.homeBannerUrl ?? mergedSite.homeBannerUrl,
          homeBannerTitle: d.homeBannerTitle ?? mergedSite.homeBannerTitle,
          homeBanners: Array.isArray(d.homeBanners) ? fsBanners : mergedSite.homeBanners,
          websiteOpen: typeof d.websiteOpen === 'boolean' ? d.websiteOpen : mergedSite.websiteOpen,
          maintenanceTitle: d.maintenanceTitle ?? mergedSite.maintenanceTitle,
          maintenanceMessage: d.maintenanceMessage ?? mergedSite.maintenanceMessage,
          announcementEnabled:
            typeof d.announcementEnabled === 'boolean'
              ? d.announcementEnabled
              : mergedSite.announcementEnabled,
          announcementTitle: d.announcementTitle ?? mergedSite.announcementTitle,
          announcementBody: d.announcementBody ?? mergedSite.announcementBody,
          announcementImageUrl: d.announcementImageUrl ?? mergedSite.announcementImageUrl,
          announcementBlink:
            typeof d.announcementBlink === 'boolean' ? d.announcementBlink : mergedSite.announcementBlink,
          announcementStyle:
            d.announcementStyle === 'urgent' || d.announcementStyle === 'gold' || d.announcementStyle === 'cyan'
              ? d.announcementStyle
              : mergedSite.announcementStyle,
          announcementPublishedAt: d.announcementPublishedAt ?? mergedSite.announcementPublishedAt,
          telegramEnabled:
            typeof d.telegramEnabled === 'boolean' ? d.telegramEnabled : mergedSite.telegramEnabled,
          telegramGateEnabled:
            typeof d.telegramGateEnabled === 'boolean' ? d.telegramGateEnabled : mergedSite.telegramGateEnabled,
          telegramGateSeconds:
            typeof d.telegramGateSeconds === 'number' ? d.telegramGateSeconds : mergedSite.telegramGateSeconds,
          telegramChannelName: d.telegramChannelName ?? mergedSite.telegramChannelName,
          telegramUrl: d.telegramUrl ?? mergedSite.telegramUrl,
          socialGateMode:
            d.socialGateMode === 'any_one' || d.socialGateMode === 'all_sequence'
              ? d.socialGateMode
              : mergedSite.socialGateMode,
          socialGateChannels: Array.isArray(d.socialGateChannels) ? fsChannels : mergedSite.socialGateChannels,
          socialSectionEnabled:
            typeof d.socialSectionEnabled === 'boolean'
              ? d.socialSectionEnabled
              : mergedSite.socialSectionEnabled,
          instagramUrl: d.instagramUrl ?? mergedSite.instagramUrl,
          youtubeUrl: d.youtubeUrl ?? mergedSite.youtubeUrl,
          whatsappUrl: d.whatsappUrl ?? mergedSite.whatsappUrl,
          ownerName: d.ownerName ?? mergedSite.ownerName,
          ownerRole: d.ownerRole ?? mergedSite.ownerRole,
          ownerBio: d.ownerBio ?? mergedSite.ownerBio,
          ownerPhotoUrl: d.ownerPhotoUrl ?? mergedSite.ownerPhotoUrl,
        };
      }
      setSiteSettings(mergedSite);
      try {
        localStorage.setItem(
          BOOT_CACHE_KEY,
          JSON.stringify({
            brandName: mergedSite.brandName,
            poweredByText: mergedSite.poweredByText,
            logoUrl: mergedSite.logoUrl,
            loadingLogoUrl: mergedSite.loadingLogoUrl,
            loadingAnimation: normalizeLoadingAnimation(mergedSite.loadingAnimation),
            loadingDurationSeconds: normalizeLoadingDuration(mergedSite.loadingDurationSeconds),
          })
        );
      } catch {
        // ignore storage errors
      }
      document.title = `${mergedSite.brandName} — Exam Books & Mock Test Portal`;

      let mergedKeys = { ...DEFAULT_KEY_SETTINGS };
      if (serverRes?.keySettings) {
        mergedKeys = { ...mergedKeys, ...serverRes.keySettings };
      }
      if (fsKeySnap?.exists()) {
        const kd = fsKeySnap.data();
        mergedKeys = {
          ...mergedKeys,
          arolinksEnabled:
            typeof kd.arolinksEnabled === 'boolean' ? kd.arolinksEnabled : mergedKeys.arolinksEnabled,
          keyGenerationEnabled:
            typeof kd.keyGenerationEnabled === 'boolean'
              ? kd.keyGenerationEnabled
              : mergedKeys.keyGenerationEnabled,
          keyVerificationRequired:
            typeof kd.keyVerificationRequired === 'boolean'
              ? kd.keyVerificationRequired
              : mergedKeys.keyVerificationRequired,
          botProtectionEnabled:
            typeof kd.botProtectionEnabled === 'boolean'
              ? kd.botProtectionEnabled
              : mergedKeys.botProtectionEnabled,
          adPageCount: typeof kd.adPageCount === 'number' ? kd.adPageCount : mergedKeys.adPageCount,
          defaultDurationDays:
            typeof kd.defaultDurationDays === 'number'
              ? kd.defaultDurationDays
              : mergedKeys.defaultDurationDays,
          customDurationDays:
            typeof kd.customDurationDays === 'number'
              ? kd.customDurationDays
              : mergedKeys.customDurationDays,
          singleDeviceBinding:
            typeof kd.singleDeviceBinding === 'boolean'
              ? kd.singleDeviceBinding
              : mergedKeys.singleDeviceBinding,
          maxActivationsPerKey:
            typeof kd.maxActivationsPerKey === 'number'
              ? kd.maxActivationsPerKey
              : mergedKeys.maxActivationsPerKey,
        };
      }
      setKeySettings(mergedKeys);

      if (serverRes?.deviceStatus) {
        setDeviceStatus(serverRes.deviceStatus);
      }
      return mergedSite;
    } catch (err) {
      console.error('Failed loading initial config:', err);
      return null;
    }
  }, [deviceId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const startedAt = Date.now();
      const [, loadedSite] = await Promise.all([testFirestoreConnection(), loadConfigAndStatus()]);
      const elapsed = Date.now() - startedAt;
      const targetSec = normalizeLoadingDuration(loadedSite?.loadingDurationSeconds ?? siteSettings.loadingDurationSeconds);
      const postConfigHoldMs = Math.max(450, targetSec * 1000 - elapsed);
      await new Promise((resolve) => setTimeout(resolve, postConfigHoldMs));
      if (active) {
        setBootLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadConfigAndStatus]);

  const handleCloseAnnouncement = useCallback(() => {
    const publishStamp = siteSettings.announcementPublishedAt || 'initial';
    try {
      localStorage.setItem(`rkx_seen_ann_${publishStamp}`, '1');
    } catch {
      // ignore storage failures
    }
    setAnnouncementOpen(false);
  }, [siteSettings.announcementPublishedAt]);

  const handleOpenAnnouncement = useCallback(() => {
    setAnnouncementOpen(true);
  }, []);

  function returnToPortalView() {
    window.history.pushState({}, '', '/');
    setView('auto');
    loadConfigAndStatus();
  }

  if (bootLoading || !authReady) {
    return (
      <AnimatePresence>
        <LoadingScreen
          brandName={siteSettings.brandName}
          poweredByText={siteSettings.poweredByText}
          logoUrl={siteSettings.logoUrl}
          loadingLogoUrl={siteSettings.loadingLogoUrl}
          loadingAnimation={siteSettings.loadingAnimation || 'orbit'}
        />
      </AnimatePresence>
    );
  }

  if (view === 'admin') {
    return (
      <AdminPanel
        user={user}
        siteSettings={siteSettings}
        keySettings={keySettings}
        themeMode={activeThemeMode}
        textAccent={activeTextAccent}
        onChangeTheme={handleChangeTheme}
        onToggleAccent={handleToggleAccent}
        onConfigUpdated={async () => {
          await loadConfigAndStatus();
        }}
        onBackToSite={returnToPortalView}
      />
    );
  }

  if (view === 'verify_step') {
    return (
      <IntermediateVerifyPage
        deviceId={deviceId}
        siteSettings={siteSettings}
        onReturnToActivation={returnToPortalView}
      />
    );
  }

  if (!siteSettings.websiteOpen) {
    return <MaintenanceScreen siteSettings={siteSettings} />;
  }

  const gateChannels = buildEffectiveSocialGateChannels(siteSettings);
  const currentGateSig = computeGateSignature(siteSettings);
  const requiresSocialGate = Boolean(
    siteSettings.telegramGateEnabled &&
      gateChannels.length > 0 &&
      verifiedGateSig !== currentGateSig
  );

  return (
    <>
      {requiresSocialGate ? (
        <TelegramGateModal
          siteSettings={siteSettings}
          onVerified={() => {
            try {
              localStorage.setItem(SOCIAL_GATE_STORAGE_KEY, currentGateSig);
            } catch {
              // ignore storage failures
            }
            setVerifiedGateSig(currentGateSig);
          }}
        />
      ) : keySettings.keyVerificationRequired === false || (deviceStatus.activated && !forceActivationGate) ? (
        <ExamPortal
          deviceId={deviceId}
          siteSettings={siteSettings}
          deviceStatus={deviceStatus}
          themeMode={activeThemeMode}
          textAccent={activeTextAccent}
          fontFamily={activeFontFamily}
          fontScale={userFontScale}
          onChangeTheme={handleChangeTheme}
          onToggleAccent={handleToggleAccent}
          onChangeFontFamily={handleChangeFontFamily}
          onChangeFontScale={handleChangeFontScale}
          onOpenAnnouncement={handleOpenAnnouncement}
          onDeactivateLocalView={() => setForceActivationGate(true)}
        />
      ) : (
        <ActivationPage
          deviceId={deviceId}
          siteSettings={siteSettings}
          keySettings={keySettings}
          onActivated={async () => {
            setForceActivationGate(false);
            await loadConfigAndStatus();
          }}
          onOpenAnnouncement={handleOpenAnnouncement}
        />
      )}

      <AnnouncementModal
        siteSettings={siteSettings}
        open={announcementOpen}
        onClose={handleCloseAnnouncement}
      />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RaavanKingXApp />
    </ErrorBoundary>
  );
}
