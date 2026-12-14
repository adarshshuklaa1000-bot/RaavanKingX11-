import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  Image,
  ImagePlus,
  Instagram,
  KeyRound,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Megaphone,
  MessageCircle,
  Palette,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Upload,
  User as UserIcon,
  UserCheck,
  XCircle,
  Youtube,
} from 'lucide-react';
import {
  OperationType,
  db,
  getAppCheckHeaders,
  handleFirestoreError,
  signInAdminWithGoogle,
  signOutAdmin,
} from '../lib/firebase';
import { DEFAULT_LOGO_URL, handleBannerError, handleLogoError } from '../lib/url';
import type {
  AccessKeyRecord,
  AdminStats,
  AroLinksLinkItem,
  HomeBannerSlide,
  IntegrationStatus,
  KeyActivationRecord,
  KeyAuditLogRecord,
  KeySessionView,
  KeySettings,
  SiteFontFamily,
  SiteLoadingAnimation,
  SiteSettings,
  SiteTextAccent,
  SiteThemeMode,
  SocialGateChannel,
} from '../types/raavankingx';
import { BrandMark } from './BrandMark';
import { TelegramGateModal } from './TelegramGateModal';
import { ThemeSwitcher } from './ThemeSwitcher';

interface AdminPanelProps {
  user: User | null;
  siteSettings: SiteSettings;
  keySettings: KeySettings;
  themeMode: SiteThemeMode;
  textAccent: SiteTextAccent;
  onChangeTheme: (mode: SiteThemeMode) => void;
  onToggleAccent: (accent: SiteTextAccent) => void;
  onConfigUpdated: () => Promise<void>;
  onBackToSite: () => void;
}

type AdminTab = 'overview' | 'branding' | 'arolinks' | 'keys' | 'free_access' | 'history';
type KeyFilter = 'all' | 'active' | 'unused' | 'expired' | 'revoked';

const DURATION_PRESETS = [
  { label: '1 Day', days: 1 },
  { label: '7 Days', days: 7 },
  { label: '15 Days', days: 15 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
  { label: '180 Days', days: 180 },
  { label: '365 Days', days: 365 },
  { label: 'Lifetime', days: 0 },
];

function hydrateSiteBanners(site: SiteSettings): SiteSettings {
  const existing = Array.isArray(site.homeBanners) ? site.homeBanners.filter((b) => b?.imageUrl) : [];
  if (existing.length === 0 && site.homeBannerUrl) {
    return {
      ...site,
      homeBanners: [
        {
          id: 'banner_1',
          imageUrl: site.homeBannerUrl,
          title: site.homeBannerTitle || '',
          linkUrl: '',
        },
      ],
    };
  }
  return { ...site, homeBanners: existing.slice(0, 7) };
}

const SAFE_URL_RULE_REGEX =
  /^(\/[a-zA-Z0-9_.\-][a-zA-Z0-9_.\-/]*(\?[a-zA-Z0-9_.\-=&%]+)?|[hH][tT][tT][pP][sS]?:\/\/[a-zA-Z0-9._-]+(:[0-9]+)?([/?#][^\s]*)?)$/;

function normalizeAdminExternalUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.replace(/[\r\n\t]+/g, '').trim();
  if (!trimmed) return '';
  if (/^javascript:|^data:|^vbscript:|^\/\//i.test(trimmed)) return '';
  if (trimmed.startsWith('/')) return trimmed.replace(/\s+/g, '');
  if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/\s+/g, '');
  return `https://${trimmed.replace(/\s+/g, '')}`;
}

function isRuleSafeUrlOrEmpty(val: string, maxLen: number): boolean {
  if (typeof val !== 'string' || val.length > maxLen) return false;
  return val === '' || SAFE_URL_RULE_REGEX.test(val);
}

function normalizeLoadingDurationSec(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(15, Math.floor(n));
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageForGlobalStore(
  file: Blob,
  kind: 'logo' | 'loading_logo' | 'activation_photo' | 'owner_photo' | 'banner' | 'announcement'
): Promise<string> {
  const mime = (file.type || 'image/png').toLowerCase();
  if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(mime)) {
    throw new Error('Please select a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Each image must be smaller than 10 MB.');
  }

  // Keep small/animated GIFs directly if they fit within Firestore publicAssets limit (~440k base64 chars)
  if (mime === 'image/gif' && file.size <= 325_000) {
    const direct = await readBlobAsDataUrl(file);
    const b64 = direct.split(',')[1] || '';
    if (b64.length >= 10 && b64.length <= 440_000) {
      return direct;
    }
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Selected file is not a valid image.'));
      el.src = objUrl;
    });

    const isIconKind = kind === 'logo' || kind === 'loading_logo' || kind === 'owner_photo';
    let maxDim = isIconKind ? 512 : 1280;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image processing.');
    }

    for (let pass = 0; pass < 4; pass++) {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      canvas.width = w;
      canvas.height = h;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      for (const fmt of ['image/webp', 'image/jpeg'] as const) {
        for (const q of [0.86, 0.76, 0.64, 0.52, 0.4]) {
          const out = canvas.toDataURL(fmt, q);
          const match = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(out);
          if (match && match[2].length <= 440_000) {
            return out;
          }
        }
      }
      maxDim = Math.max(256, Math.round(maxDim * 0.75));
    }

    throw new Error('Image is too complex to compress under the 440 KB cloud sync limit.');
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export function AdminPanel({
  user,
  siteSettings,
  keySettings,
  themeMode,
  textAccent,
  onChangeTheme,
  onToggleAccent,
  onConfigUpdated,
  onBackToSite,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [localSite, setLocalSite] = useState<SiteSettings>(() => hydrateSiteBanners(siteSettings));
  const [localKey, setLocalKey] = useState<KeySettings>(keySettings);
  const [links, setLinks] = useState<AroLinksLinkItem[]>([]);

  const [stats, setStats] = useState<AdminStats>({
    totalGeneratedKeys: 0,
    totalActiveKeys: 0,
    totalExpiredKeys: 0,
    totalUnusedKeys: 0,
    totalGenerationSessions: 0,
    completedSessions: 0,
    incompleteSessions: 0,
    blockedBotAttempts: 0,
  });
  const [keys, setKeys] = useState<AccessKeyRecord[]>([]);
  const [sessions, setSessions] = useState<KeySessionView[]>([]);
  const [activations, setActivations] = useState<KeyActivationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<KeyAuditLogRecord[]>([]);
  const [integration, setIntegration] = useState<IntegrationStatus | null>(null);

  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingKind, setUploadingKind] = useState<
    'logo' | 'loading_logo' | 'activation_photo' | 'owner_photo' | 'banner' | 'announcement' | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Hidden file input refs for direct image upload
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const loadingLogoFileRef = useRef<HTMLInputElement | null>(null);
  const activationPhotoFileRef = useRef<HTMLInputElement | null>(null);
  const ownerPhotoFileRef = useRef<HTMLInputElement | null>(null);
  const bannerFileRef = useRef<HTMLInputElement | null>(null);
  const announcementFileRef = useRef<HTMLInputElement | null>(null);

  // AroLinks API URL + Token (stored strictly on server)
  const [apiUrlInput, setApiUrlInput] = useState('');
  const [apiTokenInput, setApiTokenInput] = useState('');
  const [hasSavedToken, setHasSavedToken] = useState(false);
  const [tokenPreview, setTokenPreview] = useState('');

  // Advanced Key Manager state
  const [manualDays, setManualDays] = useState(7);
  const [manualIsLifetime, setManualIsLifetime] = useState(false);
  const [manualCustomExpiry, setManualCustomExpiry] = useState('');
  const [manualMaxActivations, setManualMaxActivations] = useState(1);
  const [manualDeviceId, setManualDeviceId] = useState('');
  const [bulkCount, setBulkCount] = useState(1);
  const [keyPrefix, setKeyPrefix] = useState('RKX');
  const [customKeyCode, setCustomKeyCode] = useState('');
  const [lastBatchKeys, setLastBatchKeys] = useState<AccessKeyRecord[]>([]);
  const [keySearch, setKeySearch] = useState('');
  const [keyFilter, setKeyFilter] = useState<KeyFilter>('all');

  // Free Access form
  const [searchDevice, setSearchDevice] = useState('');
  const [freeDeviceId, setFreeDeviceId] = useState('');
  const [freeExpiry, setFreeExpiry] = useState('');

  // Custom Ad Page Count
  const [customPageInput, setCustomPageInput] = useState(keySettings.adPageCount);

  useEffect(() => {
    setLocalSite(hydrateSiteBanners(siteSettings));
  }, [siteSettings]);

  useEffect(() => {
    setLocalKey(keySettings);
    setCustomPageInput(keySettings.adPageCount);
  }, [keySettings]);

  const adminFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      if (!user) throw new Error('Sign in required');
      const [token, appCheckHeaders] = await Promise.all([user.getIdToken(), getAppCheckHeaders()]);
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...appCheckHeaders,
          ...(options.headers || {}),
        },
      });
      const raw = await res.text();
      let data: any = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        throw new Error(`Server returned HTTP ${res.status}${raw ? `: ${raw.slice(0, 120)}` : ''}`);
      }
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data;
    },
    [user]
  );

  const loadAdminWorkspace = useCallback(async () => {
    if (!user) return;
    setLoadingData(true);
    setErrorMsg(null);
    try {
      let firestoreLinks: AroLinksLinkItem[] = [];
      try {
        const q = query(collection(db, 'arolinksLinks'), orderBy('sequence', 'asc'), limit(50));
        const snap = await getDocs(q);
        firestoreLinks = snap.docs.map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            label: String(raw.label || ''),
            destinationUrl: String(raw.destinationUrl || ''),
            sequence: Number(raw.sequence || 1),
            enabled: Boolean(raw.enabled),
            customAlias: raw.customAlias ? String(raw.customAlias) : '',
            apiOptions: raw.apiOptions ? String(raw.apiOptions) : '',
          };
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'arolinksLinks');
      }
      setLinks(firestoreLinks);

      const overview = await adminFetch('/api/admin/overview');
      setStats(overview.stats);
      setKeys(overview.keys || []);
      setSessions(overview.sessions || []);
      setActivations(overview.activations || []);
      setAuditLogs(overview.auditLogs || []);
      setIntegration(overview.integration || null);
      if (overview.arolinksCredentials) {
        setApiUrlInput(overview.arolinksCredentials.apiUrl || '');
        setHasSavedToken(Boolean(overview.arolinksCredentials.hasToken));
        setTokenPreview(overview.arolinksCredentials.tokenPreview || '');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load admin workspace');
    } finally {
      setLoadingData(false);
    }
  }, [user, adminFetch]);

  useEffect(() => {
    if (user) {
      loadAdminWorkspace();
    }
  }, [user, loadAdminWorkspace]);

  function copyText(text: string, id: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  async function syncAllToServer(
    nextSite: SiteSettings,
    nextKey: KeySettings,
    nextLinks: AroLinksLinkItem[]
  ) {
    await adminFetch('/api/admin/sync-config', {
      method: 'POST',
      body: JSON.stringify({
        siteSettings: nextSite,
        keySettings: nextKey,
        arolinksLinks: nextLinks,
      }),
    });
    await onConfigUpdated();
  }

  async function persistImageGlobally(
    dataUrl: string,
    kind: 'logo' | 'loading_logo' | 'activation_photo' | 'owner_photo' | 'banner' | 'announcement'
  ): Promise<string> {
    if (!user) throw new Error('Admin sign-in is required to upload images.');
    const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl.trim());
    if (!match) {
      throw new Error('Processed image could not be encoded for cloud storage.');
    }
    const mimeType = match[1].toLowerCase();
    const dataBase64 = match[2];
    if (dataBase64.length < 10 || dataBase64.length > 480_000) {
      throw new Error('Processed image exceeds Firestore storage limit (480 KB).');
    }

    const randHex = Math.random().toString(36).slice(2, 10);
    const assetId = `${kind}_${Date.now()}_${randHex}`.replace(/[^a-zA-Z0-9_-]/g, '_');

    try {
      await setDoc(doc(db, 'publicAssets', assetId), {
        kind,
        mimeType,
        dataBase64,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `publicAssets/${assetId}`);
    }

    const mediaUrl = `/api/media/${assetId}`;
    // Warm local container cache non-blockingly
    void fetch(mediaUrl).catch(() => {});
    return mediaUrl;
  }

  async function maybeMigrateLegacyUpload(
    url: string,
    kind: 'logo' | 'loading_logo' | 'activation_photo' | 'owner_photo' | 'banner' | 'announcement'
  ): Promise<string> {
    const trimmed = url.trim();
    if (!trimmed.startsWith('/uploads/')) return trimmed;
    try {
      const res = await fetch(trimmed, { cache: 'no-store' });
      const cc = (res.headers.get('cache-control') || '').toLowerCase();
      if (!res.ok || cc.includes('no-cache')) {
        return trimmed;
      }
      const blob = await res.blob();
      const dataUrl = await compressImageForGlobalStore(blob, kind);
      return await persistImageGlobally(dataUrl, kind);
    } catch {
      return trimmed;
    }
  }

  async function normalizeMediaUrlForSave(
    rawUrl: string,
    kind: 'logo' | 'loading_logo' | 'activation_photo' | 'owner_photo' | 'banner' | 'announcement',
    fallback = ''
  ): Promise<string> {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return fallback;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
      try {
        const res = await fetch(trimmed);
        const blob = await res.blob();
        const compressed = await compressImageForGlobalStore(blob, kind);
        return await persistImageGlobally(compressed, kind);
      } catch {
        return fallback;
      }
    }
    const migrated = await maybeMigrateLegacyUpload(trimmed, kind);
    const normalized = normalizeAdminExternalUrl(migrated);
    if (!normalized || !isRuleSafeUrlOrEmpty(normalized, 500)) {
      return fallback;
    }
    return normalized.slice(0, 500);
  }

  async function handleSaveSiteSettings(overrideSite?: SiteSettings, successText?: string) {
    if (!user) return;
    const target = overrideSite || localSite;
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const gateSeconds = Math.max(1, Math.min(30, Math.floor(Number(target.telegramGateSeconds || 5))));
      const loadingDurationSeconds = normalizeLoadingDurationSec(target.loadingDurationSeconds);

      const migratedLogoUrl = await normalizeMediaUrlForSave(target.logoUrl || DEFAULT_LOGO_URL, 'logo', DEFAULT_LOGO_URL);
      const migratedLoadingLogoUrl = await normalizeMediaUrlForSave(target.loadingLogoUrl || '', 'loading_logo', '');
      const migratedActivationPhotoUrl = await normalizeMediaUrlForSave(target.activationPhotoUrl || '', 'activation_photo', '');
      const migratedOwnerPhotoUrl = await normalizeMediaUrlForSave(target.ownerPhotoUrl || '', 'owner_photo', '');
      const migratedAnnImgUrl = await normalizeMediaUrlForSave(target.announcementImageUrl || '', 'announcement', '');

      const rawBanners = Array.isArray(target.homeBanners) ? target.homeBanners.slice(0, 7) : [];
      const cleanBanners: HomeBannerSlide[] = (
        await Promise.all(
          rawBanners.map(async (b, idx) => {
            const migratedImg = await normalizeMediaUrlForSave(String(b?.imageUrl || ''), 'banner', '');
            return {
              id: String(b?.id || `banner_${idx + 1}`).slice(0, 64),
              imageUrl: migratedImg.slice(0, 500),
              title: String(b?.title || '').trim().slice(0, 140),
              subtitle: String(b?.subtitle || '').trim().slice(0, 200),
              textStyle: (
                b?.textStyle === 'red_white' ||
                b?.textStyle === 'orange' ||
                b?.textStyle === 'gold'
                  ? b.textStyle
                  : 'white'
              ) as HomeBannerSlide['textStyle'],
              textPosition: (b?.textPosition === 'center' ? 'center' : 'bottom') as HomeBannerSlide['textPosition'],
              linkUrl: (() => {
                const n = normalizeAdminExternalUrl(b?.linkUrl || '').slice(0, 300);
                return isRuleSafeUrlOrEmpty(n, 300) ? n : '';
              })(),
            };
          })
        )
      )
        .filter((b) => Boolean(b.imageUrl) && isRuleSafeUrlOrEmpty(b.imageUrl, 500))
        .slice(0, 7);

      const cleanChannels: SocialGateChannel[] = (
        Array.isArray(target.socialGateChannels) ? target.socialGateChannels : []
      )
        .map((c, idx) => ({
          id: String(c?.id || `ch_${idx + 1}`).slice(0, 48),
          platform: (
            c?.platform === 'youtube' ||
            c?.platform === 'instagram' ||
            c?.platform === 'whatsapp' ||
            c?.platform === 'custom'
              ? c.platform
              : 'telegram'
          ) as SocialGateChannel['platform'],
          title: String(c?.title || 'Official Channel').trim().slice(0, 80),
          description: String(c?.description || '').trim().slice(0, 160),
          buttonText: String(c?.buttonText || 'JOIN NOW').trim().slice(0, 40),
          url: normalizeAdminExternalUrl(c?.url || '').slice(0, 300),
          enabled: c?.enabled !== false,
        }))
        .filter((c) => Boolean(c.url) && isRuleSafeUrlOrEmpty(c.url, 300))
        .slice(0, 10);

      const safeTheme: SiteThemeMode =
        target.themeMode === 'white' ||
        target.themeMode === 'black' ||
        target.themeMode === 'red_white'
          ? target.themeMode
          : 'obsidian';
      const safeAccent: SiteTextAccent =
        target.textAccent === 'orange' ||
        target.textAccent === 'red' ||
        target.textAccent === 'white'
          ? target.textAccent
          : 'default';
      const safeFont: SiteFontFamily =
        target.fontFamily === 'editorial' ||
        target.fontFamily === 'condensed' ||
        target.fontFamily === 'clean' ||
        target.fontFamily === 'mono'
          ? target.fontFamily
          : 'modern';

      const safeLoadingAnim: SiteLoadingAnimation =
        target.loadingAnimation === 'pulse' ||
        target.loadingAnimation === 'flip3d' ||
        target.loadingAnimation === 'float' ||
        target.loadingAnimation === 'radar' ||
        target.loadingAnimation === 'none'
          ? target.loadingAnimation
          : 'orbit';

      const cleanSocialUrl = (val: unknown): string => {
        const normalized = normalizeAdminExternalUrl(val).slice(0, 300);
        return isRuleSafeUrlOrEmpty(normalized, 300) ? normalized : '';
      };

      const sanitizedTarget: SiteSettings = {
        ...target,
        brandName: (target.brandName.trim() || 'RaavanKingX').slice(0, 60),
        poweredByText: (target.poweredByText.trim() || 'Powered by RaavanKingX').slice(0, 80),
        logoUrl: (migratedLogoUrl || DEFAULT_LOGO_URL).slice(0, 500),
        loadingLogoUrl: migratedLoadingLogoUrl.slice(0, 500),
        loadingAnimation: safeLoadingAnim,
        loadingDurationSeconds,
        activationPhotoUrl: migratedActivationPhotoUrl.slice(0, 500),
        themeMode: safeTheme,
        textAccent: safeAccent,
        fontFamily: safeFont,
        homeBanners: cleanBanners,
        homeBannerUrl: cleanBanners[0]?.imageUrl || '',
        homeBannerTitle: (cleanBanners[0]?.title || target.homeBannerTitle || '').slice(0, 140),
        maintenanceTitle: (target.maintenanceTitle || '').slice(0, 120),
        maintenanceMessage: (target.maintenanceMessage || '').slice(0, 500),
        announcementTitle: (target.announcementTitle || '').slice(0, 120),
        announcementBody: (target.announcementBody || '').slice(0, 600),
        announcementImageUrl: migratedAnnImgUrl.slice(0, 500),
        announcementBlink: Boolean(target.announcementBlink),
        announcementStyle:
          target.announcementStyle === 'urgent' || target.announcementStyle === 'gold'
            ? target.announcementStyle
            : 'cyan',
        announcementPublishedAt: (target.announcementPublishedAt || '').slice(0, 60),
        telegramEnabled: Boolean(target.telegramEnabled),
        telegramGateEnabled: Boolean(target.telegramGateEnabled),
        telegramGateSeconds: gateSeconds,
        telegramChannelName: (target.telegramChannelName || '').slice(0, 80),
        telegramUrl: cleanSocialUrl(target.telegramUrl),
        socialGateMode: target.socialGateMode === 'any_one' ? 'any_one' : 'all_sequence',
        socialGateChannels: cleanChannels,
        socialSectionEnabled: Boolean(target.socialSectionEnabled),
        instagramUrl: cleanSocialUrl(target.instagramUrl),
        youtubeUrl: cleanSocialUrl(target.youtubeUrl),
        whatsappUrl: cleanSocialUrl(target.whatsappUrl),
        ownerName: (target.ownerName || 'RaavanKingX').trim().slice(0, 80),
        ownerRole: (target.ownerRole || 'Founder & Lead Developer').trim().slice(0, 80),
        ownerBio: (target.ownerBio || '').trim().slice(0, 240),
        ownerPhotoUrl: migratedOwnerPhotoUrl.slice(0, 500),
      };

      const payload = {
        brandName: sanitizedTarget.brandName,
        poweredByText: sanitizedTarget.poweredByText,
        logoUrl: sanitizedTarget.logoUrl,
        loadingLogoUrl: sanitizedTarget.loadingLogoUrl,
        loadingAnimation: sanitizedTarget.loadingAnimation,
        loadingDurationSeconds: sanitizedTarget.loadingDurationSeconds,
        activationPhotoUrl: sanitizedTarget.activationPhotoUrl,
        themeMode: sanitizedTarget.themeMode,
        textAccent: sanitizedTarget.textAccent,
        fontFamily: sanitizedTarget.fontFamily,
        homeBannerUrl: sanitizedTarget.homeBannerUrl,
        homeBannerTitle: sanitizedTarget.homeBannerTitle,
        homeBanners: sanitizedTarget.homeBanners,
        websiteOpen: Boolean(sanitizedTarget.websiteOpen),
        maintenanceTitle: sanitizedTarget.maintenanceTitle,
        maintenanceMessage: sanitizedTarget.maintenanceMessage,
        announcementEnabled: Boolean(sanitizedTarget.announcementEnabled),
        announcementTitle: sanitizedTarget.announcementTitle,
        announcementBody: sanitizedTarget.announcementBody,
        announcementImageUrl: sanitizedTarget.announcementImageUrl,
        announcementBlink: sanitizedTarget.announcementBlink,
        announcementStyle: sanitizedTarget.announcementStyle,
        announcementPublishedAt: sanitizedTarget.announcementPublishedAt || '',
        telegramEnabled: sanitizedTarget.telegramEnabled,
        telegramGateEnabled: sanitizedTarget.telegramGateEnabled,
        telegramGateSeconds: sanitizedTarget.telegramGateSeconds,
        telegramChannelName: sanitizedTarget.telegramChannelName,
        telegramUrl: sanitizedTarget.telegramUrl,
        socialGateMode: sanitizedTarget.socialGateMode,
        socialGateChannels: sanitizedTarget.socialGateChannels,
        socialSectionEnabled: sanitizedTarget.socialSectionEnabled,
        instagramUrl: sanitizedTarget.instagramUrl,
        youtubeUrl: sanitizedTarget.youtubeUrl,
        whatsappUrl: sanitizedTarget.whatsappUrl,
        ownerName: sanitizedTarget.ownerName,
        ownerRole: sanitizedTarget.ownerRole,
        ownerBio: sanitizedTarget.ownerBio,
        ownerPhotoUrl: sanitizedTarget.ownerPhotoUrl,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      };
      try {
        await setDoc(doc(db, 'siteSettings', 'main'), payload);
      } catch (firstErr) {
        try {
          await user.getIdToken(true);
          await setDoc(doc(db, 'siteSettings', 'main'), {
            ...payload,
            updatedAt: serverTimestamp(),
            updatedBy: user.uid,
          });
        } catch (retryErr) {
          handleFirestoreError(retryErr || firstErr, OperationType.WRITE, 'siteSettings/main');
        }
      }
      await syncAllToServer(sanitizedTarget, localKey, links);
      try {
        localStorage.setItem(
          'rkx_boot_cache_v1',
          JSON.stringify({
            brandName: sanitizedTarget.brandName,
            poweredByText: sanitizedTarget.poweredByText,
            logoUrl: sanitizedTarget.logoUrl,
            loadingLogoUrl: sanitizedTarget.loadingLogoUrl,
            loadingAnimation: sanitizedTarget.loadingAnimation || 'orbit',
            loadingDurationSeconds: sanitizedTarget.loadingDurationSeconds || 1,
          })
        );
      } catch {
        // ignore storage quota errors
      }
      setLocalSite(sanitizedTarget);
      setNotice(
        successText || 'All settings, uploads, timing, themes, banners, and profile saved globally for all visitors!'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save site settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleDirectImageUpload(
    file: File | undefined,
    kind: 'logo' | 'loading_logo' | 'activation_photo' | 'owner_photo' | 'announcement'
  ) {
    if (!file) return;
    setUploadingKind(kind);
    setErrorMsg(null);
    setNotice(null);

    try {
      const dataUrl = await compressImageForGlobalStore(file, kind);
      const uploadedUrl = await persistImageGlobally(dataUrl, kind);

      const updated: SiteSettings = {
        ...localSite,
        ...(kind === 'logo' ? { logoUrl: uploadedUrl } : {}),
        ...(kind === 'loading_logo' ? { loadingLogoUrl: uploadedUrl } : {}),
        ...(kind === 'activation_photo' ? { activationPhotoUrl: uploadedUrl } : {}),
        ...(kind === 'owner_photo' ? { ownerPhotoUrl: uploadedUrl } : {}),
        ...(kind === 'announcement' ? { announcementImageUrl: uploadedUrl } : {}),
      };
      setLocalSite(updated);
      const label =
        kind === 'logo'
          ? 'Brand logo'
          : kind === 'loading_logo'
            ? 'Loading screen logo'
            : kind === 'activation_photo'
              ? 'Key verify screen photo'
              : kind === 'owner_photo'
                ? 'Owner / Developer photo'
                : 'Announcement image';
      await handleSaveSiteSettings(updated, `${label} uploaded to cloud and applied live for all visitors!`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingKind(null);
    }
  }

  async function handleMultiBannerUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const current = Array.isArray(localSite.homeBanners) ? localSite.homeBanners : [];
    const remainingSlots = Math.max(0, 7 - current.length);
    if (remainingSlots === 0) {
      setErrorMsg('Maximum 7 home banners allowed. Remove an existing slide first.');
      return;
    }

    const picked = Array.from(fileList).slice(0, remainingSlots);
    setUploadingKind('banner');
    setErrorMsg(null);
    setNotice(null);

    try {
      const newSlides: HomeBannerSlide[] = [];
      for (let i = 0; i < picked.length; i++) {
        const dataUrl = await compressImageForGlobalStore(picked[i], 'banner');
        const uploadedUrl = await persistImageGlobally(dataUrl, 'banner');
        newSlides.push({
          id: `banner_${Date.now()}_${i}`,
          imageUrl: uploadedUrl,
          title: '',
          subtitle: '',
          textStyle: 'red_white',
          textPosition: 'bottom',
          linkUrl: '',
        });
      }

      const nextBanners = [...current, ...newSlides].slice(0, 7);
      const updated: SiteSettings = {
        ...localSite,
        homeBanners: nextBanners,
        homeBannerUrl: nextBanners[0]?.imageUrl || '',
        homeBannerTitle: nextBanners[0]?.title || '',
      };
      setLocalSite(updated);
      await handleSaveSiteSettings(
        updated,
        `Uploaded ${newSlides.length} banner${newSlides.length > 1 ? 's' : ''} (${nextBanners.length}/7 active globally)!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Banner upload failed');
    } finally {
      setUploadingKind(null);
    }
  }

  function updateBannerSlide(idx: number, patch: Partial<HomeBannerSlide>) {
    const next = [...localSite.homeBanners];
    if (!next[idx]) return;
    next[idx] = { ...next[idx], ...patch };
    setLocalSite({
      ...localSite,
      homeBanners: next,
      homeBannerUrl: next[0]?.imageUrl || '',
      homeBannerTitle: next[0]?.title || '',
    });
  }

  function moveBannerSlide(idx: number, dir: -1 | 1) {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= localSite.homeBanners.length) return;
    const next = [...localSite.homeBanners];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setLocalSite({
      ...localSite,
      homeBanners: next,
      homeBannerUrl: next[0]?.imageUrl || '',
      homeBannerTitle: next[0]?.title || '',
    });
  }

  function removeBannerSlide(idx: number) {
    const next = localSite.homeBanners.filter((_, i) => i !== idx);
    setLocalSite({
      ...localSite,
      homeBanners: next,
      homeBannerUrl: next[0]?.imageUrl || '',
      homeBannerTitle: next[0]?.title || '',
    });
  }

  function addSocialGateChannel(platform: SocialGateChannel['platform'] = 'telegram') {
    const current = Array.isArray(localSite.socialGateChannels) ? localSite.socialGateChannels : [];
    if (current.length >= 10) {
      setErrorMsg('Maximum 10 sequential channels allowed.');
      return;
    }
    const defaults: Record<SocialGateChannel['platform'], { title: string; desc: string; btn: string }> = {
      telegram: {
        title: 'TELEGRAM',
        desc: 'Join our Telegram channel for updates & resources!',
        btn: 'JOIN NOW',
      },
      youtube: {
        title: 'Subscribe on YouTube',
        desc: 'Subscribe to our official YouTube channel for lectures!',
        btn: 'Subscribe Now',
      },
      instagram: {
        title: 'Follow on Instagram',
        desc: 'Follow us for daily exam reels & tricks!',
        btn: 'Follow Instagram',
      },
      whatsapp: {
        title: 'Join WhatsApp Community',
        desc: 'Get instant alerts and updates directly on WhatsApp!',
        btn: 'Join Now',
      },
      custom: {
        title: 'Join Official Channel',
        desc: 'Visit our official community page!',
        btn: 'Visit Now',
      },
    };
    const preset = defaults[platform];
    const next: SocialGateChannel[] = [
      ...current,
      {
        id: `ch_${Date.now()}_${current.length + 1}`,
        platform,
        title: preset.title,
        description: preset.desc,
        buttonText: preset.btn,
        url: '',
        enabled: true,
      },
    ];
    setLocalSite({ ...localSite, socialGateChannels: next });
  }

  function updateSocialGateChannel(idx: number, patch: Partial<SocialGateChannel>) {
    const next = [...(localSite.socialGateChannels || [])];
    if (!next[idx]) return;
    next[idx] = { ...next[idx], ...patch };
    setLocalSite({ ...localSite, socialGateChannels: next });
  }

  function moveSocialGateChannel(idx: number, dir: -1 | 1) {
    const current = [...(localSite.socialGateChannels || [])];
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= current.length) return;
    const [moved] = current.splice(idx, 1);
    current.splice(targetIdx, 0, moved);
    setLocalSite({ ...localSite, socialGateChannels: current });
  }

  function removeSocialGateChannel(idx: number) {
    const next = (localSite.socialGateChannels || []).filter((_, i) => i !== idx);
    setLocalSite({ ...localSite, socialGateChannels: next });
  }

  function importSocialUrlsToGate() {
    const items: SocialGateChannel[] = [];
    if (localSite.telegramUrl?.trim()) {
      items.push({
        id: `ch_tg_${Date.now()}`,
        platform: 'telegram',
        title: 'TELEGRAM',
        description: `Join ${localSite.telegramChannelName || localSite.brandName} on Telegram for updates & study resources!`,
        buttonText: 'JOIN NOW',
        url: localSite.telegramUrl.trim(),
        enabled: true,
      });
    }
    if (localSite.youtubeUrl?.trim()) {
      items.push({
        id: `ch_yt_${Date.now() + 1}`,
        platform: 'youtube',
        title: 'Subscribe on YouTube',
        description: 'Subscribe to our official YouTube channel for lectures & tutorials!',
        buttonText: 'Subscribe Now',
        url: localSite.youtubeUrl.trim(),
        enabled: true,
      });
    }
    if (localSite.instagramUrl?.trim()) {
      items.push({
        id: `ch_ig_${Date.now() + 2}`,
        platform: 'instagram',
        title: 'Follow on Instagram',
        description: 'Follow us for daily tricks, announcements, and community posts!',
        buttonText: 'Follow Instagram',
        url: localSite.instagramUrl.trim(),
        enabled: true,
      });
    }
    if (localSite.whatsappUrl?.trim()) {
      items.push({
        id: `ch_wa_${Date.now() + 3}`,
        platform: 'whatsapp',
        title: 'Join WhatsApp Community',
        description: 'Become part of our community to receive instant updates!',
        buttonText: 'Join Now',
        url: localSite.whatsappUrl.trim(),
        enabled: true,
      });
    }
    if (items.length === 0) {
      setErrorMsg('Please enter at least one Social URL above before syncing.');
      return;
    }
    setLocalSite({ ...localSite, socialGateChannels: items });
    setNotice(`Synced ${items.length} social channels into the sequential Join Gate!`);
  }

  async function handlePublishAnnouncementNow() {
    const publishedSite: SiteSettings = {
      ...localSite,
      announcementEnabled: true,
      announcementPublishedAt: new Date().toISOString(),
    };
    setLocalSite(publishedSite);
    await handleSaveSiteSettings(
      publishedSite,
      'Announcement published live! All users opening the Mock Portal will now see the center popup.'
    );
  }

  async function handleSaveKeySettings(overrideKey?: KeySettings) {
    if (!user) return;
    const target = overrideKey || localKey;
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const payload = {
        arolinksEnabled: Boolean(target.arolinksEnabled),
        keyGenerationEnabled: Boolean(target.keyGenerationEnabled),
        keyVerificationRequired: target.keyVerificationRequired !== false,
        botProtectionEnabled: target.botProtectionEnabled !== false,
        adPageCount: Math.max(1, Math.min(15, Math.floor(target.adPageCount))),
        defaultDurationDays: Math.max(0, Math.min(3650, Math.floor(target.defaultDurationDays))),
        customDurationDays: Math.max(0, Math.min(3650, Math.floor(target.customDurationDays))),
        singleDeviceBinding: Boolean(target.singleDeviceBinding),
        maxActivationsPerKey: Math.max(1, Math.min(100, Math.floor(target.maxActivationsPerKey))),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      };
      try {
        await setDoc(doc(db, 'keySettings', 'main'), payload);
      } catch (firstErr) {
        try {
          await user.getIdToken(true);
          await setDoc(doc(db, 'keySettings', 'main'), {
            ...payload,
            updatedAt: serverTimestamp(),
            updatedBy: user.uid,
          });
        } catch (retryErr) {
          handleFirestoreError(retryErr || firstErr, OperationType.WRITE, 'keySettings/main');
        }
      }
      await syncAllToServer(localSite, target, links);
      setLocalKey(target);
      setNotice('Key verification, anti-bot protection & AroLinks configuration saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save key settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAroLinksCredentials(e: React.FormEvent) {
    e.preventDefault();
    if (!apiUrlInput.trim()) {
      setErrorMsg('AroLinks API URL is required.');
      return;
    }
    if (!apiTokenInput.trim() && !hasSavedToken) {
      setErrorMsg('AroLinks API Token is required.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await adminFetch('/api/admin/arolinks/credentials', {
        method: 'POST',
        body: JSON.stringify({
          apiUrl: apiUrlInput.trim(),
          apiToken: apiTokenInput.trim(),
        }),
      });
      setApiTokenInput('');
      setHasSavedToken(Boolean(res.arolinksCredentials?.hasToken));
      setTokenPreview(res.arolinksCredentials?.tokenPreview || '');
      setIntegration(res.integration || null);
      setNotice('AroLinks API URL and Token saved securely on the server.');
      await onConfigUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save AroLinks credentials');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestAroLinksApi() {
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await adminFetch('/api/admin/arolinks/test-connection', { method: 'POST' });
      setNotice(`AroLinks API check succeeded! Short URL: ${res.testShortUrl}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AroLinks connection test failed');
    }
  }

  async function handleGenerateManualKey(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);
    try {
      const count = Math.max(1, Math.min(50, Math.floor(bulkCount || 1)));
      const res = await adminFetch('/api/admin/keys/manual', {
        method: 'POST',
        body: JSON.stringify({
          durationDays: manualIsLifetime ? 0 : manualDays,
          isLifetime: manualIsLifetime,
          customExpiresAt: manualCustomExpiry || null,
          maxActivations: manualMaxActivations,
          boundDeviceId: count === 1 ? manualDeviceId.trim() || null : null,
          count,
          prefix: keyPrefix.trim() || 'RKX',
          customKeyCode: count === 1 ? customKeyCode.trim() || null : null,
        }),
      });
      const createdList: AccessKeyRecord[] = res.keys || (res.key ? [res.key] : []);
      setLastBatchKeys(createdList);
      setNotice(
        createdList.length > 1
          ? `Generated ${createdList.length} keys successfully!`
          : `Generated Key: ${createdList[0]?.keyCode}`
      );
      setManualDeviceId('');
      setManualCustomExpiry('');
      setCustomKeyCode('');
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate key(s)');
    }
  }

  async function handleExtendKey(keyCode: string, options: { addDays?: number; setLifetime?: boolean }) {
    setErrorMsg(null);
    setNotice(null);
    try {
      await adminFetch(`/api/admin/keys/${encodeURIComponent(keyCode)}/extend`, {
        method: 'POST',
        body: JSON.stringify(options),
      });
      setNotice(
        options.setLifetime
          ? `Upgraded ${keyCode} to Lifetime validity.`
          : `Extended ${keyCode} by +${options.addDays} days.`
      );
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extend key');
    }
  }

  async function handleRevokeKey(keyCode: string) {
    setErrorMsg(null);
    try {
      await adminFetch(`/api/admin/keys/${encodeURIComponent(keyCode)}/revoke`, { method: 'POST' });
      setNotice(`Revoked key ${keyCode}`);
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to revoke key');
    }
  }

  async function handleReactivateKey(keyCode: string) {
    setErrorMsg(null);
    try {
      await adminFetch(`/api/admin/keys/${encodeURIComponent(keyCode)}/reactivate`, { method: 'POST' });
      setNotice(`Restored key ${keyCode}`);
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to restore key');
    }
  }

  async function handleDeleteKey(keyCode: string) {
    setErrorMsg(null);
    try {
      await adminFetch(`/api/admin/keys/${encodeURIComponent(keyCode)}`, { method: 'DELETE' });
      setNotice(`Deleted key ${keyCode}`);
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete key');
    }
  }

  async function handleResetDevice(params: { keyCode?: string; deviceId?: string }) {
    setErrorMsg(null);
    try {
      await adminFetch('/api/admin/devices/reset', {
        method: 'POST',
        body: JSON.stringify(params),
      });
      setNotice('Device binding reset successfully.');
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset device');
    }
  }

  async function handleGrantFreeAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!freeDeviceId.trim()) {
      setErrorMsg('Enter a Device ID to grant free access.');
      return;
    }
    try {
      await adminFetch('/api/admin/free-access/grant', {
        method: 'POST',
        body: JSON.stringify({
          deviceId: freeDeviceId.trim(),
          expiresAt: freeExpiry ? new Date(freeExpiry).toISOString() : null,
        }),
      });
      setNotice(`Granted Free Access to ${freeDeviceId.trim()}`);
      setFreeDeviceId('');
      setFreeExpiry('');
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to grant free access');
    }
  }

  async function handleRevokeFreeAccess(deviceId: string) {
    try {
      await adminFetch('/api/admin/free-access/revoke', {
        method: 'POST',
        body: JSON.stringify({ deviceId }),
      });
      setNotice(`Revoked Free Access for ${deviceId}`);
      await loadAdminWorkspace();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to revoke free access');
    }
  }

  async function handleSyncRecordsToFirestore() {
    if (!user) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      for (const k of keys.slice(0, 30)) {
        await setDoc(doc(db, 'accessKeys', k.keyCode), {
          keyCode: k.keyCode,
          boundDeviceId: k.boundDeviceId || '',
          durationDays: k.durationDays,
          isLifetime: k.isLifetime,
          maxActivations: k.maxActivations,
          activationCount: k.activationCount,
          status: k.status,
          source: k.source,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const s of sessions.slice(0, 30)) {
        await setDoc(doc(db, 'keyGenerationSessions', s.sessionId), {
          sessionId: s.sessionId,
          deviceId: s.deviceId,
          status: s.status,
          requiredSteps: s.requiredSteps,
          completedSteps: s.completedSteps,
          issuedKeyCode: s.issuedKeyCode || '',
          createdAt: serverTimestamp(),
          expiresAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const a of activations.slice(0, 30)) {
        await setDoc(doc(db, 'keyActivations', a.id), {
          deviceId: a.deviceId,
          keyCode: a.keyCode || '',
          accessType: a.accessType,
          status: a.status,
          activatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const log of auditLogs.slice(0, 20)) {
        await setDoc(doc(db, 'keyAuditLogs', log.id), {
          action: log.action,
          actor: log.actor,
          targetId: log.targetId,
          detail: log.detail,
          createdAt: serverTimestamp(),
        });
      }
      setNotice('Synchronized keys, sessions, activations, and audit logs to Firestore.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Firestore sync failed');
    } finally {
      setSaving(false);
    }
  }

  function exportKeysCsv(list: AccessKeyRecord[]) {
    const header = ['KeyCode', 'Status', 'Source', 'BoundDeviceId', 'Uses', 'MaxActivations', 'Expiry', 'CreatedAt'];
    const rows = list.map((k) => [
      k.keyCode,
      k.status,
      k.source,
      k.boundDeviceId || 'Unbound',
      String(k.activationCount),
      String(k.maxActivations),
      k.isLifetime ? 'Lifetime' : k.expiresAt || `${k.durationDays}d`,
      k.createdAt,
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raavankingx-keys-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const filteredKeys = useMemo(() => {
    const q = keySearch.trim().toLowerCase();
    const now = Date.now();
    return keys.filter((k) => {
      const isExpired = k.status === 'expired' || (k.expiresAt ? new Date(k.expiresAt).getTime() <= now : false);
      const effectiveStatus = k.status === 'revoked' ? 'revoked' : isExpired ? 'expired' : k.status;
      if (keyFilter !== 'all' && effectiveStatus !== keyFilter) return false;
      if (q) {
        const hay = `${k.keyCode} ${k.boundDeviceId || ''} ${k.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [keys, keySearch, keyFilter]);

  if (!user) {
    return (
      <div className="min-h-screen rkx-ambient-bg flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[28px] border rkx-card p-8 text-center">
          <div className="flex justify-center">
            <BrandMark brandName={siteSettings.brandName} logoUrl={siteSettings.logoUrl} size="lg" shape="square" animated />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold rkx-text-primary">
            {siteSettings.brandName} Admin Console
          </h1>
          <p className="mt-2 text-sm rkx-text-muted">
            Sign in with your verified administrator Google account to manage themes, uploads, banners, social links, announcements, AroLinks, and keys.
          </p>
          <button
            type="button"
            onClick={() => signInAdminWithGoogle()}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-2xl rkx-cta-primary px-5 py-3.5 text-sm font-bold shadow-[0_10px_28px_rgba(34,211,238,0.28)] hover:opacity-95 transition-opacity"
          >
            <LogIn className="h-4 w-4" />
            Sign in with Google
          </button>
          <button
            type="button"
            onClick={onBackToSite}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-2xl border rkx-border rkx-surface-2 px-5 py-2.5 text-xs font-semibold rkx-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Portal
          </button>
        </div>
      </div>
    );
  }

  const filteredActivations = searchDevice.trim()
    ? activations.filter((a) => a.deviceId.toLowerCase().includes(searchDevice.trim().toLowerCase()))
    : activations;

  return (
    <div className="min-h-screen rkx-ambient-bg flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b rkx-header-bar backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark brandName={localSite.brandName} logoUrl={localSite.logoUrl} size="sm" shape="square" animated />
            <div className="min-w-0">
              <p className="font-display text-base font-extrabold rkx-text-primary truncate">
                {localSite.brandName} <span className="rkx-text-accent">Admin</span>
              </p>
              <p className="text-[11px] rkx-text-muted truncate">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <ThemeSwitcher
              themeMode={themeMode}
              textAccent={textAccent}
              onChangeTheme={onChangeTheme}
              onToggleAccent={onToggleAccent}
              compact
            />

            <button
              type="button"
              onClick={() => {
                const toggled = { ...localSite, websiteOpen: !localSite.websiteOpen };
                setLocalSite(toggled);
                handleSaveSiteSettings(toggled);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                localSite.websiteOpen
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {localSite.websiteOpen ? 'Site: Open' : 'Site: Closed'}
            </button>

            <button
              type="button"
              onClick={onBackToSite}
              className="rounded-xl border rkx-border rkx-surface-2 px-3.5 py-2 text-xs font-semibold rkx-text-primary hover:border-cyan-500/40 whitespace-nowrap shrink-0"
            >
              View Site
            </button>

            <button
              type="button"
              onClick={() => signOutAdmin()}
              className="inline-flex items-center gap-1.5 rounded-xl border rkx-border rkx-surface px-3 py-2 text-xs font-semibold rkx-text-muted hover:text-rose-500 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6 flex-1">
        {/* Sleek Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl rkx-card border">
          {(
            [
              ['overview', 'Overview & Stats'],
              ['branding', 'Themes, 7 Banners & Social'],
              ['keys', 'Advanced Key Manager'],
              ['arolinks', 'AroLinks Ad Settings'],
              ['free_access', 'Free Device Access'],
              ['history', 'Sessions & Audit Logs'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'rkx-cta-primary shadow-[0_6px_20px_rgba(34,211,238,0.25)]'
                  : 'rkx-text-muted hover:rkx-text-primary hover:rkx-surface-2'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-emerald-700 dark:text-emerald-300 font-semibold underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="text-rose-700 dark:text-rose-300 font-semibold underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & STATS */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold rkx-text-primary">Portal &amp; Key Overview</h2>
                <p className="text-xs rkx-text-muted">Real-time license counts, verification sessions, and master switches.</p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={loadAdminWorkspace}
                  disabled={loadingData}
                  className="inline-flex items-center gap-1.5 rounded-xl border rkx-border rkx-surface-2 px-3.5 py-2 text-xs font-semibold rkx-text-primary hover:border-cyan-500/40"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={handleSyncRecordsToFirestore}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl rkx-cta-primary px-4 py-2 text-xs font-bold"
                >
                  <Save className="h-3.5 w-3.5" />
                  Sync Records to Firebase
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5">
              {[
                ['Total Keys', stats.totalGeneratedKeys, 'rkx-text-primary'],
                ['Active Keys', stats.totalActiveKeys, 'text-emerald-600 dark:text-emerald-400'],
                ['Expired Keys', stats.totalExpiredKeys, 'text-rose-600 dark:text-rose-400'],
                ['Unused Keys', stats.totalUnusedKeys, 'rkx-text-brand-accent'],
                ['Total Sessions', stats.totalGenerationSessions, 'rkx-text-accent'],
                ['Completed', stats.completedSessions, 'text-emerald-600 dark:text-emerald-300'],
                ['Incomplete', stats.incompleteSessions, 'rkx-text-muted'],
                ['Blocked Bots', stats.blockedBotAttempts ?? 0, 'text-rose-500'],
              ].map(([label, val, color]) => (
                <div key={String(label)} className="rounded-2xl border rkx-card p-4">
                  <p className="text-[11px] rkx-text-muted">{label}</p>
                  <p className={`mt-2 font-mono-tabular text-2xl font-extrabold ${color}`}>{val}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="rounded-2xl border rkx-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold rkx-text-primary">Website Status</p>
                  <p className="text-xs rkx-text-muted">Open or maintenance lock</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...localSite, websiteOpen: !localSite.websiteOpen };
                    setLocalSite(next);
                    handleSaveSiteSettings(next);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                    localSite.websiteOpen
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {localSite.websiteOpen ? 'Open' : 'Closed'}
                </button>
              </div>

              <div className="rounded-2xl border rkx-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold rkx-text-primary">Social Join Gate</p>
                  <p className="text-xs rkx-text-muted">Force join + {localSite.telegramGateSeconds || 5}s wait before portal</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...localSite, telegramGateEnabled: !localSite.telegramGateEnabled };
                    setLocalSite(next);
                    handleSaveSiteSettings(next);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                    localSite.telegramGateEnabled
                      ? 'bg-cyan-500/20 rkx-text-accent'
                      : 'rkx-surface-2 rkx-text-muted'
                  }`}
                >
                  {localSite.telegramGateEnabled ? 'Active' : 'Off'}
                </button>
              </div>

              <div className="rounded-2xl border rkx-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold rkx-text-primary">Key Verification System</p>
                  <p className="text-xs rkx-text-muted">
                    {localKey.keyVerificationRequired !== false
                      ? 'Key page required before Exam Portal'
                      : 'OFF — Users enter Exam Portal directly'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = {
                      ...localKey,
                      keyVerificationRequired: localKey.keyVerificationRequired === false,
                    };
                    setLocalKey(next);
                    handleSaveKeySettings(next);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                    localKey.keyVerificationRequired !== false
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {localKey.keyVerificationRequired !== false ? 'Required' : 'Bypassed (OFF)'}
                </button>
              </div>

              <div className="rounded-2xl border rkx-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold rkx-text-primary">Anti-Bot Key Guard</p>
                  <p className="text-xs rkx-text-muted">Blocks automated bots &amp; instant callback scripts</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = {
                      ...localKey,
                      botProtectionEnabled: localKey.botProtectionEnabled === false,
                    };
                    setLocalKey(next);
                    handleSaveKeySettings(next);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                    localKey.botProtectionEnabled !== false
                      ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'rkx-surface-2 rkx-text-muted'
                  }`}
                >
                  {localKey.botProtectionEnabled !== false ? 'Protected' : 'Off'}
                </button>
              </div>

              <div className="rounded-2xl border rkx-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold rkx-text-primary">AroLinks Integration</p>
                  <p className="text-xs rkx-text-muted">Master toggle for Ad links</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...localKey, arolinksEnabled: !localKey.arolinksEnabled };
                    setLocalKey(next);
                    handleSaveKeySettings(next);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                    localKey.arolinksEnabled
                      ? 'bg-cyan-500/20 rkx-text-accent'
                      : 'rkx-surface-2 rkx-text-muted'
                  }`}
                >
                  {localKey.arolinksEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="rounded-2xl border rkx-card p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold rkx-text-primary">Key Generation</p>
                  <p className="text-xs rkx-text-muted">Allow users to create keys</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...localKey, keyGenerationEnabled: !localKey.keyGenerationEnabled };
                    setLocalKey(next);
                    handleSaveKeySettings(next);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold ${
                    localKey.keyGenerationEnabled
                      ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300'
                      : 'rkx-surface-2 rkx-text-muted'
                  }`}
                >
                  {localKey.keyGenerationEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>

            {integration && (
              <div className="rounded-2xl border border-amber-500/35 rkx-card p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h3 className="text-sm font-bold rkx-text-brand-accent">Server AroLinks API Health</h3>
                  <button
                    type="button"
                    onClick={handleTestAroLinksApi}
                    className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold rkx-text-accent hover:bg-cyan-500/20"
                  >
                    Test AroLinks API Now
                  </button>
                </div>
                <p className="text-xs rkx-text-muted">
                  API Configured: <strong className="rkx-text-primary">{integration.arolinksApiConfigured ? 'Yes' : 'No'}</strong> · Callback Mode:{' '}
                  <strong className="rkx-text-primary">{integration.completionVerificationMode}</strong>
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: THEMES, LOGOS, KEY PHOTO, OWNER PROFILE, 7-BANNERS, SOCIAL GATE & ANNOUNCEMENT */}
        {activeTab === 'branding' && (
          <div className="space-y-6">
            {/* Global Website Theme, Text Color & Font Family Defaults */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold rkx-text-primary flex items-center gap-2">
                  <Palette className="h-5 w-5 rkx-text-accent" />
                  Default Website Theme, Text Color &amp; Typography
                </h2>
                <p className="text-xs rkx-text-muted mt-0.5">
                  Configure the default appearance (including 2-Color Red &amp; White, Crisp White, Pure Black, Obsidian, Text Color, and Font Family). Visitors can also customize these inside the 3-line Menu Dashboard.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider rkx-text-muted">Background Theme</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['red_white', 'Red & White', 'linear-gradient(135deg,#FFFFFF 50%,#DC2626 50%)'],
                        ['white', 'Crisp White', '#FFFFFF'],
                        ['black', 'Pure Black', '#000000'],
                        ['obsidian', 'Obsidian', '#060A17'],
                      ] as const
                    ).map(([modeId, label, swatch]) => {
                      const active = localSite.themeMode === modeId;
                      return (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() => {
                            setLocalSite({ ...localSite, themeMode: modeId });
                            onChangeTheme(modeId);
                          }}
                          className={`rounded-xl border px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                            active
                              ? 'border-red-500 bg-red-500/15 rkx-text-primary ring-2 ring-red-500/35'
                              : 'rkx-border rkx-surface-2 rkx-text-muted'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-slate-400/50 shrink-0"
                            style={{ background: swatch }}
                          />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider rkx-text-muted">Text Color Mode</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['default', 'Auto Default', '#22D3EE'],
                        ['red', 'Crimson Red', '#DC2626'],
                        ['orange', 'Vibrant Orange', '#F97316'],
                        ['white', 'Pure White', '#FFFFFF'],
                      ] as const
                    ).map(([accentId, label, swatch]) => {
                      const active = localSite.textAccent === accentId;
                      return (
                        <button
                          key={accentId}
                          type="button"
                          onClick={() => {
                            setLocalSite({ ...localSite, textAccent: accentId });
                            onToggleAccent(accentId);
                          }}
                          className={`rounded-xl border px-3 py-2.5 text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                            active
                              ? 'border-orange-500 bg-orange-500/15 rkx-text-primary ring-2 ring-orange-500/35'
                              : 'rkx-border rkx-surface-2 rkx-text-muted'
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full border border-slate-400/50 shrink-0"
                            style={{ backgroundColor: swatch }}
                          />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider rkx-text-muted flex items-center gap-1.5">
                    <Type className="h-3.5 w-3.5" />
                    Default Font Style
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['modern', 'Modern (Outfit)'],
                        ['editorial', 'Serif (Playfair)'],
                        ['condensed', 'Bold (Oswald)'],
                        ['clean', 'Clean (DM Sans)'],
                        ['mono', 'Mono (JetBrains)'],
                      ] as const
                    ).map(([fontId, label]) => {
                      const active = (localSite.fontFamily || 'modern') === fontId;
                      return (
                        <button
                          key={fontId}
                          type="button"
                          onClick={() => setLocalSite({ ...localSite, fontFamily: fontId })}
                          className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-all ${
                            active
                              ? 'border-cyan-500 bg-cyan-500/15 rkx-text-primary ring-2 ring-cyan-500/35'
                              : 'rkx-border rkx-surface-2 rkx-text-muted'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Brand Identity + Direct Header Logo, Loading Logo & Key Verify Photo Upload */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold rkx-text-primary">
                  Brand Identity, Logos &amp; Key Verify Screen Photo
                </h2>
                <p className="text-xs rkx-text-muted">
                  Upload separate images for the Header Logo, Animated Loading Screen Logo, and Key Verification Screen Photo directly from your device.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium rkx-text-muted mb-1.5">Brand Name</label>
                  <input
                    type="text"
                    value={localSite.brandName}
                    onChange={(e) => setLocalSite({ ...localSite, brandName: e.target.value })}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium rkx-text-muted mb-1.5">Footer Powered By Text</label>
                  <input
                    type="text"
                    value={localSite.poweredByText}
                    onChange={(e) => setLocalSite({ ...localSite, poweredByText: e.target.value })}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Main Header & Portal Logo Upload Card */}
                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <BrandMark brandName={localSite.brandName} logoUrl={localSite.logoUrl} size="md" shape="square" animated={false} />
                    <div>
                      <p className="text-xs font-bold rkx-text-primary">Main Brand Logo</p>
                      <p className="text-[11px] rkx-text-muted">Header, Auth &amp; Social Popup</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={logoFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleDirectImageUpload(file, 'logo');
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingKind === 'logo'}
                      onClick={() => logoFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl rkx-cta-primary px-3 py-2 text-xs font-bold"
                    >
                      {uploadingKind === 'logo' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      Upload Logo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setLocalSite({
                          ...localSite,
                          logoUrl: DEFAULT_LOGO_URL,
                        })
                      }
                      className="rounded-xl border rkx-border rkx-surface-2 px-3 py-2 text-xs rkx-text-muted hover:rkx-text-primary"
                    >
                      Reset
                    </button>
                  </div>
                  <input
                    type="text"
                    value={localSite.logoUrl}
                    onChange={(e) => setLocalSite({ ...localSite, logoUrl: e.target.value })}
                    placeholder="/assets/raavankingx-logo.jpg or https://..."
                    className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-mono-tabular rkx-text-muted focus:outline-none"
                  />
                </div>

                {/* Dedicated Loading Screen Logo & Animation Card */}
                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <BrandMark
                      brandName={localSite.brandName}
                      logoUrl={localSite.loadingLogoUrl || localSite.logoUrl}
                      size="md"
                      shape="circle"
                      animated={(localSite.loadingAnimation || 'orbit') !== 'none'}
                      animationStyle={localSite.loadingAnimation || 'orbit'}
                    />
                    <div>
                      <p className="text-xs font-bold rkx-text-primary">Loading Screen Logo &amp; Animation</p>
                      <p className="text-[11px] rkx-text-muted">Live preview shown during startup splash</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={loadingLogoFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleDirectImageUpload(file, 'loading_logo');
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingKind === 'loading_logo'}
                      onClick={() => loadingLogoFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl rkx-cta-reversed px-3 py-2 text-xs font-bold"
                    >
                      {uploadingKind === 'loading_logo' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload Loading Logo
                    </button>
                    {localSite.loadingLogoUrl && (
                      <button
                        type="button"
                        onClick={() => setLocalSite({ ...localSite, loadingLogoUrl: '' })}
                        className="rounded-xl border rkx-border rkx-surface-2 px-3 py-2 text-xs rkx-text-muted hover:rkx-text-primary"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={localSite.loadingLogoUrl}
                    onChange={(e) => setLocalSite({ ...localSite, loadingLogoUrl: e.target.value })}
                    placeholder="Optional — defaults to Brand Logo"
                    className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-mono-tabular rkx-text-muted focus:outline-none"
                  />
                  <div className="space-y-1.5 pt-1">
                    <label className="block text-[11px] font-bold uppercase tracking-wider rkx-text-muted">
                      Loading Animation Style
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'orbit', label: 'Golden Orbit' },
                          { id: 'pulse', label: 'Neon Pulse' },
                          { id: 'flip3d', label: '3D Coin Spin' },
                          { id: 'float', label: 'Floating Aura' },
                          { id: 'radar', label: 'Radar Wave' },
                          { id: 'none', label: 'Static (None)' },
                        ] as Array<{ id: SiteLoadingAnimation; label: string }>
                      ).map((opt) => {
                        const active = (localSite.loadingAnimation || 'orbit') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setLocalSite({ ...localSite, loadingAnimation: opt.id })}
                            className={`rounded-xl border px-2.5 py-2 text-[11px] font-bold transition-all ${
                              active
                                ? 'border-amber-400 bg-amber-500/20 text-amber-500 dark:text-amber-300 shadow-sm'
                                : 'rkx-border rkx-card-flat rkx-text-muted hover:rkx-text-primary'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Loading Page Timing (1-15 Seconds) */}
                  <div className="space-y-2 pt-2 border-t rkx-border">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider rkx-text-muted">
                        <Clock className="h-3.5 w-3.5 rkx-text-accent" />
                        Loading Page Timing
                      </label>
                      <span className="font-mono-tabular text-xs font-extrabold rkx-text-accent">
                        {normalizeLoadingDurationSec(localSite.loadingDurationSeconds)}s
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLocalSite({
                            ...localSite,
                            loadingDurationSeconds: Math.max(
                              1,
                              normalizeLoadingDurationSec(localSite.loadingDurationSeconds) - 1
                            ),
                          })
                        }
                        className="rounded-lg border rkx-border rkx-card-flat px-2.5 py-1 text-xs font-bold rkx-text-primary hover:border-cyan-500/40"
                      >
                        -1s
                      </button>
                      <input
                        type="range"
                        min={1}
                        max={15}
                        step={1}
                        value={normalizeLoadingDurationSec(localSite.loadingDurationSeconds)}
                        onChange={(e) =>
                          setLocalSite({
                            ...localSite,
                            loadingDurationSeconds: normalizeLoadingDurationSec(e.target.value),
                          })
                        }
                        className="flex-1 accent-cyan-400 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setLocalSite({
                            ...localSite,
                            loadingDurationSeconds: Math.min(
                              15,
                              normalizeLoadingDurationSec(localSite.loadingDurationSeconds) + 1
                            ),
                          })
                        }
                        className="rounded-lg border rkx-border rkx-card-flat px-2.5 py-1 text-xs font-bold rkx-text-primary hover:border-cyan-500/40"
                      >
                        +1s
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {[1, 2, 3, 5, 8, 12].map((sec) => {
                        const active = normalizeLoadingDurationSec(localSite.loadingDurationSeconds) === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setLocalSite({ ...localSite, loadingDurationSeconds: sec })}
                            className={`rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] font-bold transition-colors ${
                              active
                                ? 'border-cyan-400 bg-cyan-500/20 rkx-text-accent'
                                : 'rkx-border rkx-card-flat rkx-text-muted hover:rkx-text-primary'
                            }`}
                          >
                            {sec}s
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Dedicated Key Verify Screen Photo Upload Card */}
                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    {localSite.activationPhotoUrl ? (
                      <img
                        src={localSite.activationPhotoUrl}
                        alt="Key Verify Hero"
                        onError={handleBannerError}
                        className="h-12 w-20 rounded-xl object-cover border rkx-border shrink-0"
                      />
                    ) : (
                      <div className="h-12 w-20 rounded-xl border border-dashed rkx-border flex items-center justify-center rkx-text-muted shrink-0">
                        <Image className="h-5 w-5" />
                      </div>
                    )}
                    <div>
                      <p className="text-xs font-bold rkx-text-primary">Key Verify Screen Photo</p>
                      <p className="text-[11px] rkx-text-muted">Displayed on Key Activation card</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={activationPhotoFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleDirectImageUpload(file, 'activation_photo');
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingKind === 'activation_photo'}
                      onClick={() => activationPhotoFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/40 bg-orange-500/15 px-3 py-2 text-xs font-bold text-orange-600 dark:text-orange-300"
                    >
                      {uploadingKind === 'activation_photo' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload Key Photo
                    </button>
                    {localSite.activationPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setLocalSite({ ...localSite, activationPhotoUrl: '' })}
                        className="rounded-xl border rkx-border rkx-surface-2 px-3 py-2 text-xs rkx-text-muted hover:rkx-text-primary"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={localSite.activationPhotoUrl || ''}
                    onChange={(e) => setLocalSite({ ...localSite, activationPhotoUrl: e.target.value })}
                    placeholder="Optional photo URL for Key Verify screen"
                    className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-mono-tabular rkx-text-muted focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Developer / Owner Profile Card (Shown Inside 3-Line Menu Dashboard) */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div>
                <h3 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                  <Code2 className="h-4 w-4 rkx-text-accent" />
                  Owner / Developer Profile (3-Line Menu Dashboard)
                </h3>
                <p className="text-xs rkx-text-muted">
                  Upload your owner photo, name, role, and bio. Users see this inside the 3-line Hamburger Dashboard Drawer.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5 items-start">
                <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3 text-center">
                  <div className="mx-auto h-20 w-20 rounded-2xl overflow-hidden border rkx-border bg-slate-900/10 flex items-center justify-center">
                    {localSite.ownerPhotoUrl ? (
                      <img
                        src={localSite.ownerPhotoUrl}
                        alt={localSite.ownerName || 'Owner'}
                        onError={handleLogoError}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserIcon className="h-8 w-8 rkx-text-muted" />
                    )}
                  </div>
                  <input
                    ref={ownerPhotoFileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleDirectImageUpload(file, 'owner_photo');
                    }}
                  />
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingKind === 'owner_photo'}
                      onClick={() => ownerPhotoFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl rkx-cta-primary px-3 py-2 text-xs font-bold"
                    >
                      {uploadingKind === 'owner_photo' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload Owner Photo
                    </button>
                    {localSite.ownerPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setLocalSite({ ...localSite, ownerPhotoUrl: '' })}
                        className="rounded-xl border rkx-border rkx-surface-2 px-3 py-2 text-xs rkx-text-muted"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium rkx-text-muted mb-1.5">Owner / Developer Name</label>
                    <input
                      type="text"
                      value={localSite.ownerName || ''}
                      onChange={(e) => setLocalSite({ ...localSite, ownerName: e.target.value })}
                      placeholder="RaavanKingX"
                      className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium rkx-text-muted mb-1.5">Role / Title</label>
                    <input
                      type="text"
                      value={localSite.ownerRole || ''}
                      onChange={(e) => setLocalSite({ ...localSite, ownerRole: e.target.value })}
                      placeholder="Founder & Lead Developer"
                      className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium rkx-text-muted mb-1.5">Developer Bio / About</label>
                    <textarea
                      rows={3}
                      value={localSite.ownerBio || ''}
                      onChange={(e) => setLocalSite({ ...localSite, ownerBio: e.target.value })}
                      placeholder="Building fast mock tests, smart revision mixes, and curated study resources."
                      className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 7-Banner Multi-Upload, Bigger Carousel & Text Overlay Editor */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                    <ImagePlus className="h-4 w-4 rkx-text-accent" />
                    Large Home Banners Carousel ({localSite.homeBanners.length} / 7 Slots)
                  </h3>
                  <p className="text-xs rkx-text-muted">
                    Upload up to 7 large banners and write custom Headlines &amp; Subtitles with 2-color Red &amp; White or vibrant text styles directly on each banner.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={bannerFileRef}
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const files = e.target.files;
                      void handleMultiBannerUpload(files).finally(() => {
                        if (bannerFileRef.current) bannerFileRef.current.value = '';
                      });
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingKind === 'banner' || localSite.homeBanners.length >= 7}
                    onClick={() => bannerFileRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl rkx-cta-primary px-4 py-2 text-xs font-bold disabled:opacity-45"
                  >
                    {uploadingKind === 'banner' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    {localSite.homeBanners.length >= 7
                      ? '7 / 7 Limit Reached'
                      : `Upload Banners (${7 - localSite.homeBanners.length} left)`}
                  </button>
                </div>
              </div>

              {localSite.homeBanners.length === 0 ? (
                <div className="rounded-2xl border border-dashed rkx-border rkx-surface p-8 text-center text-xs rkx-text-muted">
                  No home banners uploaded yet. Click &ldquo;Upload Banners&rdquo; above to add up to 7 large promotional slides.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {localSite.homeBanners.map((slide, idx) => (
                    <div
                      key={slide.id}
                      className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3"
                    >
                      <div className="relative overflow-hidden rounded-xl border rkx-border bg-black/20">
                        <img
                          src={slide.imageUrl}
                          alt={slide.title || `Banner ${idx + 1}`}
                          onError={handleBannerError}
                          className="w-full h-44 object-cover"
                        />
                        {(slide.title || slide.subtitle) && (
                          <div
                            className={`absolute inset-0 flex flex-col justify-end p-3 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent ${
                              slide.textPosition === 'center' ? 'justify-center items-center text-center' : ''
                            }`}
                          >
                            {slide.title && (
                              <span
                                className={`text-sm font-black leading-tight ${
                                  slide.textStyle === 'red_white'
                                    ? 'bg-red-600 text-white px-2.5 py-0.5 rounded-lg inline-block'
                                    : slide.textStyle === 'orange'
                                      ? 'text-orange-400'
                                      : slide.textStyle === 'gold'
                                        ? 'text-amber-300'
                                        : 'text-white'
                                }`}
                              >
                                {slide.title}
                              </span>
                            )}
                            {slide.subtitle && (
                              <span className="mt-1 text-[11px] font-medium text-white/90 line-clamp-1">
                                {slide.subtitle}
                              </span>
                            )}
                          </div>
                        )}
                        <span className="absolute top-2 left-2 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold font-mono-tabular text-white">
                          Slide #{idx + 1}
                        </span>
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBannerSlide(idx, -1)}
                            className="rounded-lg bg-slate-950/80 p-1.5 text-white disabled:opacity-35 hover:bg-slate-900"
                            title="Move earlier"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === localSite.homeBanners.length - 1}
                            onClick={() => moveBannerSlide(idx, 1)}
                            className="rounded-lg bg-slate-950/80 p-1.5 text-white disabled:opacity-35 hover:bg-slate-900"
                            title="Move later"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBannerSlide(idx)}
                            className="rounded-lg bg-rose-600/90 p-1.5 text-white hover:bg-rose-600"
                            title="Delete banner"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <input
                          type="text"
                          value={slide.title || ''}
                          onChange={(e) => updateBannerSlide(idx, { title: e.target.value })}
                          placeholder="Headline text to write on banner..."
                          className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-semibold rkx-text-primary focus:outline-none"
                        />
                        <input
                          type="text"
                          value={slide.subtitle || ''}
                          onChange={(e) => updateBannerSlide(idx, { subtitle: e.target.value })}
                          placeholder="Optional subtitle / badge text on banner..."
                          className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs rkx-text-primary focus:outline-none"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={slide.textStyle || 'red_white'}
                            onChange={(e) =>
                              updateBannerSlide(idx, {
                                textStyle: e.target.value as HomeBannerSlide['textStyle'],
                              })
                            }
                            className="rounded-xl border rkx-border rkx-card-flat px-2.5 py-2 text-xs font-semibold rkx-text-primary focus:outline-none"
                          >
                            <option value="red_white">Red &amp; White Style</option>
                            <option value="white">Pure White</option>
                            <option value="orange">Vibrant Orange</option>
                            <option value="gold">Royal Gold</option>
                          </select>
                          <select
                            value={slide.textPosition || 'bottom'}
                            onChange={(e) =>
                              updateBannerSlide(idx, {
                                textPosition: e.target.value as HomeBannerSlide['textPosition'],
                              })
                            }
                            className="rounded-xl border rkx-border rkx-card-flat px-2.5 py-2 text-xs font-semibold rkx-text-primary focus:outline-none"
                          >
                            <option value="bottom">Bottom Overlay</option>
                            <option value="center">Center Overlay</option>
                          </select>
                          <input
                            type="url"
                            value={slide.linkUrl || ''}
                            onChange={(e) => updateBannerSlide(idx, { linkUrl: e.target.value })}
                            placeholder="Tap link (https://...)"
                            className="rounded-xl border rkx-border rkx-card-flat px-2.5 py-2 text-xs font-mono-tabular rkx-text-muted focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Social Links Hub (Instagram, YouTube, WhatsApp, Telegram) */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                    <Share2 className="h-4 w-4 rkx-text-accent" />
                    Social &amp; Community Links Section
                  </h3>
                  <p className="text-xs rkx-text-muted">
                    Add your Instagram, YouTube, WhatsApp, and Telegram links. Shown inside the 3-line Menu Dashboard &amp; Portal Social Bar.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 rounded-xl border rkx-border rkx-surface px-3.5 py-2 text-xs font-semibold rkx-text-primary">
                  <input
                    type="checkbox"
                    checked={localSite.socialSectionEnabled}
                    onChange={(e) => setLocalSite({ ...localSite, socialSectionEnabled: e.target.checked })}
                    className="h-4 w-4 accent-cyan-500"
                  />
                  Show Social Bar
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold rkx-text-muted mb-1.5">
                    <Instagram className="h-3.5 w-3.5 text-pink-500" />
                    Instagram URL
                  </label>
                  <input
                    type="url"
                    value={localSite.instagramUrl}
                    onChange={(e) => setLocalSite({ ...localSite, instagramUrl: e.target.value })}
                    placeholder="https://instagram.com/yourhandle"
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold rkx-text-muted mb-1.5">
                    <Youtube className="h-3.5 w-3.5 text-red-500" />
                    YouTube Channel URL
                  </label>
                  <input
                    type="url"
                    value={localSite.youtubeUrl}
                    onChange={(e) => setLocalSite({ ...localSite, youtubeUrl: e.target.value })}
                    placeholder="https://youtube.com/@yourchannel"
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold rkx-text-muted mb-1.5">
                    <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
                    WhatsApp Channel / Group URL
                  </label>
                  <input
                    type="url"
                    value={localSite.whatsappUrl}
                    onChange={(e) => setLocalSite({ ...localSite, whatsappUrl: e.target.value })}
                    placeholder="https://whatsapp.com/channel/... or https://wa.me/..."
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold rkx-text-muted mb-1.5">
                    <Send className="h-3.5 w-3.5 text-sky-500" />
                    Telegram Channel URL
                  </label>
                  <input
                    type="url"
                    value={localSite.telegramUrl}
                    onChange={(e) => setLocalSite({ ...localSite, telegramUrl: e.target.value })}
                    placeholder="https://t.me/raavankingx"
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Sequential Force Social Join Gate + Live Popup Preview */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 rkx-text-accent" />
                    Join Our Official Channels — Force Sequential Gate &amp; Live Preview
                  </h3>
                  <p className="text-xs rkx-text-muted">
                    When enabled, visitors must visit &amp; verify all channels in sequence (with automatic wait timer) before entering Key Verify or the Exam Portal.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 rounded-xl border rkx-border rkx-surface px-3.5 py-2 text-xs font-semibold rkx-text-primary">
                    <input
                      type="checkbox"
                      checked={localSite.telegramEnabled}
                      onChange={(e) => setLocalSite({ ...localSite, telegramEnabled: e.target.checked })}
                      className="h-4 w-4 accent-cyan-500"
                    />
                    Telegram Active
                  </label>
                  <label className="inline-flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-600 dark:text-red-300">
                    <input
                      type="checkbox"
                      checked={localSite.telegramGateEnabled}
                      onChange={(e) => setLocalSite({ ...localSite, telegramGateEnabled: e.target.checked })}
                      className="h-4 w-4 accent-red-600"
                    />
                    Force Join Gate (ON/OFF)
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.9fr] gap-6 items-start">
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs rkx-text-muted mb-1">Gate Sequence Rule</label>
                      <select
                        value={localSite.socialGateMode || 'all_sequence'}
                        onChange={(e) =>
                          setLocalSite({
                            ...localSite,
                            socialGateMode: e.target.value === 'any_one' ? 'any_one' : 'all_sequence',
                          })
                        }
                        className="w-full rounded-xl border rkx-border rkx-surface px-3 py-2.5 text-xs font-bold rkx-text-primary"
                      >
                        <option value="all_sequence">All Channels in Sequence</option>
                        <option value="any_one">Any 1 Channel</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs rkx-text-muted mb-1">Return Wait (Seconds)</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={localSite.telegramGateSeconds}
                        onChange={(e) =>
                          setLocalSite({
                            ...localSite,
                            telegramGateSeconds: Math.max(1, Math.min(30, Number(e.target.value) || 5)),
                          })
                        }
                        className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs rkx-text-muted mb-1">Primary Channel Name</label>
                      <input
                        type="text"
                        value={localSite.telegramChannelName}
                        onChange={(e) => setLocalSite({ ...localSite, telegramChannelName: e.target.value })}
                        className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 text-xs rkx-text-primary"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div>
                      <p className="text-xs font-bold rkx-text-primary">
                        Gate Channels ({(localSite.socialGateChannels || []).filter((c) => c.enabled && c.url.trim()).length} Active / {(localSite.socialGateChannels || []).length} Total)
                      </p>
                      <p className="text-[11px] rkx-text-muted">
                        Only links toggled Active below appear in the visitor Join Gate popup.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const current = Array.isArray(localSite.socialGateChannels) ? localSite.socialGateChannels : [];
                          if (current.length > 0) {
                            const updated = current.map((ch, idx) => ({ ...ch, enabled: idx === 0 }));
                            setLocalSite({ ...localSite, socialGateChannels: updated });
                            setNotice('Only Step #1 is kept Active in the Join Gate. Click Save below to publish.');
                          } else if (localSite.telegramUrl?.trim()) {
                            setLocalSite({
                              ...localSite,
                              socialGateChannels: [
                                {
                                  id: `ch_tg_${Date.now()}`,
                                  platform: 'telegram',
                                  title: 'TELEGRAM',
                                  description: `Join ${localSite.telegramChannelName || localSite.brandName} on Telegram for updates!`,
                                  buttonText: 'JOIN NOW',
                                  url: localSite.telegramUrl.trim(),
                                  enabled: true,
                                },
                              ],
                            });
                            setNotice('Set only 1 Active link (Telegram) in Join Gate. Click Save below to publish.');
                          } else {
                            addSocialGateChannel('telegram');
                          }
                        }}
                        className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold rkx-text-brand-accent"
                      >
                        Use 1 Active Link Only
                      </button>
                      <button
                        type="button"
                        onClick={importSocialUrlsToGate}
                        className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-bold rkx-text-accent"
                      >
                        Sync Social URLs Above
                      </button>
                      <button
                        type="button"
                        onClick={() => addSocialGateChannel('telegram')}
                        className="inline-flex items-center gap-1 rounded-xl rkx-cta-primary px-3 py-1.5 text-[11px] font-bold"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Channel Step
                      </button>
                    </div>
                  </div>

                  {(!localSite.socialGateChannels || localSite.socialGateChannels.length === 0) ? (
                    <div className="rounded-2xl border border-dashed rkx-border rkx-surface p-5 text-xs rkx-text-muted">
                      No custom gate sequence added yet — the popup automatically builds steps from your Telegram, YouTube, Instagram, and WhatsApp URLs above. Click &ldquo;Sync Social URLs Above&rdquo; or &ldquo;Add Channel Step&rdquo; to customize titles, button labels, and exact order.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {localSite.socialGateChannels.map((ch, idx) => (
                        <div key={ch.id} className="rounded-2xl border rkx-border rkx-surface p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-slate-950/80 text-white px-2 py-0.5 text-[11px] font-bold font-mono-tabular">
                                Step #{idx + 1}
                              </span>
                              <select
                                value={ch.platform}
                                onChange={(e) =>
                                  updateSocialGateChannel(idx, {
                                    platform: e.target.value as SocialGateChannel['platform'],
                                  })
                                }
                                className="rounded-lg border rkx-border rkx-card-flat px-2.5 py-1 text-xs font-semibold rkx-text-primary"
                              >
                                <option value="telegram">Telegram</option>
                                <option value="youtube">YouTube</option>
                                <option value="instagram">Instagram</option>
                                <option value="whatsapp">WhatsApp</option>
                                <option value="custom">Custom Link</option>
                              </select>
                              <label className="inline-flex items-center gap-1.5 text-xs rkx-text-muted">
                                <input
                                  type="checkbox"
                                  checked={ch.enabled}
                                  onChange={(e) => updateSocialGateChannel(idx, { enabled: e.target.checked })}
                                  className="h-3.5 w-3.5 accent-cyan-500"
                                />
                                Active
                              </label>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveSocialGateChannel(idx, -1)}
                                className="rounded-lg border rkx-border px-2 py-1 text-[11px] rkx-text-muted disabled:opacity-35"
                              >
                                Up
                              </button>
                              <button
                                type="button"
                                disabled={idx === (localSite.socialGateChannels?.length || 0) - 1}
                                onClick={() => moveSocialGateChannel(idx, 1)}
                                className="rounded-lg border rkx-border px-2 py-1 text-[11px] rkx-text-muted disabled:opacity-35"
                              >
                                Down
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSocialGateChannel(idx)}
                                className="rounded-lg bg-rose-600/90 p-1.5 text-white hover:bg-rose-600"
                                title="Remove channel"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={ch.title}
                              onChange={(e) => updateSocialGateChannel(idx, { title: e.target.value })}
                              placeholder="Card Title (e.g. TELEGRAM)"
                              className="rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-semibold rkx-text-primary"
                            />
                            <input
                              type="text"
                              value={ch.buttonText}
                              onChange={(e) => updateSocialGateChannel(idx, { buttonText: e.target.value })}
                              placeholder="Button Text (e.g. JOIN NOW)"
                              className="rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-semibold rkx-text-primary"
                            />
                          </div>
                          <input
                            type="text"
                            value={ch.description}
                            onChange={(e) => updateSocialGateChannel(idx, { description: e.target.value })}
                            placeholder="Short description on card..."
                            className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs rkx-text-primary"
                          />
                          <input
                            type="url"
                            value={ch.url}
                            onChange={(e) => updateSocialGateChannel(idx, { url: e.target.value })}
                            placeholder="https://..."
                            className="w-full rounded-xl border rkx-border rkx-card-flat px-3 py-2 text-xs font-mono-tabular rkx-text-muted"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live User Popup Preview matching Screenshot */}
                <div className="rounded-2xl border rkx-border bg-slate-950/60 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Live User Gate Preview
                    </span>
                    <span className="text-[11px] font-mono-tabular text-slate-400">
                      {localSite.telegramGateEnabled ? 'LOCKED ON' : 'GATE OFF'}
                    </span>
                  </div>
                  <TelegramGateModal siteSettings={localSite} onVerified={() => {}} previewMode />
                </div>
              </div>
            </div>

            {/* Center Announcement Popup + Blink + Image Upload + Publish Now */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                    <Megaphone className="h-4 w-4 rkx-text-brand-accent" />
                    Center Announcement Popup (Mock Portal)
                  </h3>
                  <p className="text-xs rkx-text-muted">
                    Appears dead-center when the Mock Portal opens. Enable Blink Alert for urgent attention.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 rounded-xl border rkx-border rkx-surface px-3.5 py-2 text-xs font-semibold rkx-text-primary">
                    <input
                      type="checkbox"
                      checked={localSite.announcementEnabled}
                      onChange={(e) => setLocalSite({ ...localSite, announcementEnabled: e.target.checked })}
                      className="h-4 w-4 accent-cyan-500"
                    />
                    Popup Enabled
                  </label>

                  <label className="inline-flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={localSite.announcementBlink}
                      onChange={(e) => setLocalSite({ ...localSite, announcementBlink: e.target.checked })}
                      className="h-4 w-4 accent-amber-500"
                    />
                    <BellRing className="h-3.5 w-3.5" />
                    Blink Effect
                  </label>
                </div>
              </div>

              {/* Alert Theme Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs rkx-text-muted mr-1">Popup Style:</span>
                {(
                  [
                    ['cyan', 'Cyan Neon'],
                    ['urgent', 'Urgent Red Alert'],
                    ['gold', 'Royal Gold'],
                  ] as const
                ).map(([styleId, label]) => (
                  <button
                    key={styleId}
                    type="button"
                    onClick={() => setLocalSite({ ...localSite, announcementStyle: styleId })}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold border transition-colors ${
                      localSite.announcementStyle === styleId
                        ? 'border-cyan-500 bg-cyan-500/20 rkx-text-primary'
                        : 'rkx-border rkx-surface rkx-text-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Announcement Image Upload */}
              <div className="rounded-2xl border rkx-border rkx-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold rkx-text-primary">Announcement Image (Optional)</span>
                  <div className="flex items-center gap-2">
                    <input
                      ref={announcementFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleDirectImageUpload(file, 'announcement');
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingKind === 'announcement'}
                      onClick={() => announcementFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-bold rkx-text-accent"
                    >
                      {uploadingKind === 'announcement' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      Upload Popup Image
                    </button>
                    {localSite.announcementImageUrl && (
                      <button
                        type="button"
                        onClick={() => setLocalSite({ ...localSite, announcementImageUrl: '' })}
                        className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {localSite.announcementImageUrl && (
                  <img
                    src={localSite.announcementImageUrl}
                    alt="Announcement preview"
                    onError={handleBannerError}
                    className="max-h-44 rounded-xl border rkx-border object-cover"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-xs font-medium rkx-text-muted mb-1.5">Announcement Title</label>
                  <input
                    type="text"
                    value={localSite.announcementTitle}
                    onChange={(e) => setLocalSite({ ...localSite, announcementTitle: e.target.value })}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium rkx-text-muted mb-1.5">Announcement Message</label>
                  <textarea
                    rows={3}
                    value={localSite.announcementBody}
                    onChange={(e) => setLocalSite({ ...localSite, announcementBody: e.target.value })}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handlePublishAnnouncementNow}
                  className="inline-flex items-center gap-2 rounded-xl rkx-cta-reversed px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider shadow-[0_8px_24px_rgba(147,51,234,0.3)]"
                >
                  <Sparkles className="h-4 w-4" />
                  Publish Announcement Now
                </button>
                {localSite.announcementPublishedAt && (
                  <span className="text-[11px] font-mono-tabular rkx-text-muted">
                    Last Published: {new Date(localSite.announcementPublishedAt).toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            {/* Website Shutdown Control */}
            <div className="rounded-[24px] border rkx-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold rkx-text-primary">Website Shutdown Control</h3>
                  <p className="text-xs rkx-text-muted">Turn off to immediately close the site to visitors.</p>
                </div>
                <input
                  type="checkbox"
                  checked={localSite.websiteOpen}
                  onChange={(e) => setLocalSite({ ...localSite, websiteOpen: e.target.checked })}
                  className="h-5 w-5 accent-cyan-500"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Maintenance Title</label>
                  <input
                    type="text"
                    value={localSite.maintenanceTitle}
                    onChange={(e) => setLocalSite({ ...localSite, maintenanceTitle: e.target.value })}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Maintenance Message</label>
                  <input
                    type="text"
                    value={localSite.maintenanceMessage}
                    onChange={(e) => setLocalSite({ ...localSite, maintenanceMessage: e.target.value })}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleSaveSiteSettings()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl rkx-cta-primary px-7 py-3.5 text-sm font-extrabold shadow-[0_10px_28px_rgba(34,211,238,0.25)] hover:opacity-95"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving All Settings...' : 'Save Themes, Fonts, Logos, Banners, Social Gate & Profile'}
            </button>
          </div>
        )}

        {/* TAB 3: ADVANCED KEY MANAGEMENT */}
        {activeTab === 'keys' && (
          <div className="space-y-6">
            <form
              onSubmit={handleGenerateManualKey}
              className="rounded-[24px] border rkx-card p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                    <KeyRound className="h-4 w-4 rkx-text-brand-accent" />
                    Advanced Key Generator (Single, Custom &amp; Bulk)
                  </h2>
                  <p className="text-xs rkx-text-muted">
                    Create custom-named keys or generate up to 50 keys in one batch with device &amp; expiry controls.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 p-1 rounded-xl rkx-surface border rkx-border">
                  <button
                    type="button"
                    onClick={() => setBulkCount(1)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      bulkCount === 1 ? 'bg-cyan-500/20 rkx-text-accent' : 'rkx-text-muted'
                    }`}
                  >
                    Single Key
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkCount(10)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      bulkCount > 1 ? 'bg-purple-500/20 text-purple-700 dark:text-purple-300' : 'rkx-text-muted'
                    }`}
                  >
                    Bulk Batch
                  </button>
                </div>
              </div>

              {/* Duration Presets */}
              <div className="flex flex-wrap items-center gap-2">
                {DURATION_PRESETS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    onClick={() => {
                      if (p.days === 0) {
                        setManualIsLifetime(true);
                        setManualDays(0);
                      } else {
                        setManualIsLifetime(false);
                        setManualDays(p.days);
                      }
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      (p.days === 0 && manualIsLifetime) || (!manualIsLifetime && manualDays === p.days)
                        ? 'border-cyan-500 bg-cyan-500/20 rkx-text-primary'
                        : 'rkx-border rkx-surface rkx-text-muted'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {bulkCount > 1 ? (
                  <div>
                    <label className="block text-xs rkx-text-muted mb-1">Batch Quantity (2–50)</label>
                    <input
                      type="number"
                      min={2}
                      max={50}
                      value={bulkCount}
                      onChange={(e) => setBulkCount(Math.max(2, Math.min(50, Number(e.target.value) || 2)))}
                      className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs rkx-text-muted mb-1">Custom Key Code (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. RKX-VIP-2026"
                      value={customKeyCode}
                      onChange={(e) => setCustomKeyCode(e.target.value.toUpperCase())}
                      className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Key Prefix</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={keyPrefix}
                    onChange={(e) => setKeyPrefix(e.target.value.toUpperCase())}
                    placeholder="RKX"
                    className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Custom Expiry (Optional)</label>
                  <input
                    type="datetime-local"
                    value={manualCustomExpiry}
                    onChange={(e) => setManualCustomExpiry(e.target.value)}
                    className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 text-xs rkx-text-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Max Activations</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={manualMaxActivations}
                    onChange={(e) => setManualMaxActivations(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Bind Device ID (Single)</label>
                  <input
                    type="text"
                    disabled={bulkCount > 1}
                    placeholder={bulkCount > 1 ? 'Unbound in bulk' : 'RKXDEV_...'}
                    value={manualDeviceId}
                    onChange={(e) => setManualDeviceId(e.target.value)}
                    className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary disabled:opacity-45"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl rkx-cta-primary px-5 py-2.5 text-xs font-extrabold"
              >
                <Plus className="h-4 w-4" />
                {bulkCount > 1 ? `Generate ${bulkCount} Keys Batch` : 'Generate Access Key'}
              </button>

              {lastBatchKeys.length > 0 && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                      Latest Generated ({lastBatchKeys.length})
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          lastBatchKeys.map((k) => k.keyCode).join('\n'),
                          'bulk_copy'
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-200"
                    >
                      {copiedId === 'bulk_copy' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      Copy All Keys
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {lastBatchKeys.map((bk) => (
                      <span
                        key={bk.keyCode}
                        className="rounded-lg border border-emerald-500/35 rkx-surface px-2.5 py-1 font-mono-tabular text-xs font-semibold rkx-text-brand-accent"
                      >
                        {bk.keyCode}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* Keys Directory + Filters + CSV Export */}
            <div className="rounded-[24px] border rkx-card overflow-hidden">
              <div className="p-5 border-b rkx-border space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold rkx-text-primary">Issued Access Keys Directory</h3>
                    <p className="text-xs rkx-text-muted">
                      Showing {filteredKeys.length} of {keys.length} keys · Extend, reset binding, revoke, restore, or delete.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportKeysCsv(filteredKeys)}
                    className="inline-flex items-center gap-1.5 rounded-xl border rkx-border rkx-surface-2 px-3.5 py-2 text-xs font-semibold rkx-text-accent hover:border-cyan-500/40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 rounded-xl border rkx-border rkx-surface px-3.5 flex-1">
                    <Search className="h-4 w-4 rkx-text-muted shrink-0" />
                    <input
                      type="text"
                      value={keySearch}
                      onChange={(e) => setKeySearch(e.target.value)}
                      placeholder="Search by Key Code, Device ID, or Source..."
                      className="w-full bg-transparent py-2.5 text-xs rkx-text-primary placeholder:opacity-50 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['all', 'active', 'unused', 'expired', 'revoked'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setKeyFilter(status)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold capitalize transition-colors ${
                          keyFilter === status
                            ? 'rkx-cta-primary'
                            : 'border rkx-border rkx-surface rkx-text-muted hover:rkx-text-primary'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="rkx-surface rkx-text-muted border-b rkx-border">
                    <tr>
                      <th className="px-4 py-3 font-medium">Key Code</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Bound Device</th>
                      <th className="px-4 py-3 font-medium">Uses</th>
                      <th className="px-4 py-3 font-medium">Expiry</th>
                      <th className="px-4 py-3 font-medium text-right">Advanced Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y rkx-border">
                    {filteredKeys.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center rkx-text-muted">
                          No matching access keys found.
                        </td>
                      </tr>
                    ) : (
                      filteredKeys.map((k) => {
                        const isExpired =
                          k.status === 'expired' ||
                          (k.expiresAt ? new Date(k.expiresAt).getTime() <= Date.now() : false);
                        const displayStatus =
                          k.status === 'revoked' ? 'revoked' : isExpired ? 'expired' : k.status;
                        const statusStyle =
                          displayStatus === 'active'
                            ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/35'
                            : displayStatus === 'unused'
                              ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/35'
                              : displayStatus === 'revoked'
                                ? 'text-rose-700 dark:text-rose-300 bg-rose-500/15 border-rose-500/35'
                                : 'rkx-text-muted rkx-surface-2 rkx-border';

                        return (
                          <tr key={k.keyCode} className="hover:opacity-95">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tabular font-bold rkx-text-brand-accent">{k.keyCode}</span>
                                <button
                                  type="button"
                                  onClick={() => copyText(k.keyCode, k.keyCode)}
                                  className="rkx-text-muted hover:rkx-text-accent"
                                  title="Copy key"
                                >
                                  {copiedId === k.keyCode ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              </div>
                              <span className="text-[10px] uppercase rkx-text-muted">{k.source}</span>
                            </td>
                            <td className="px-4 py-3">
                              <span className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-bold capitalize ${statusStyle}`}>
                                {displayStatus}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular rkx-text-primary">
                              {k.boundDeviceId || 'Unbound'}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular rkx-text-primary">
                              {k.activationCount} / {k.maxActivations}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular rkx-text-primary">
                              {k.isLifetime
                                ? 'Lifetime'
                                : k.expiresAt
                                  ? new Date(k.expiresAt).toLocaleDateString()
                                  : `${k.durationDays}d`}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {!k.isLifetime && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleExtendKey(k.keyCode, { addDays: 7 })}
                                      className="rounded-lg border rkx-border rkx-surface-2 px-2 py-1 text-[11px] font-semibold rkx-text-accent hover:border-cyan-500"
                                    >
                                      +7d
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleExtendKey(k.keyCode, { addDays: 30 })}
                                      className="rounded-lg border rkx-border rkx-surface-2 px-2 py-1 text-[11px] font-semibold rkx-text-accent hover:border-cyan-500"
                                    >
                                      +30d
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleExtendKey(k.keyCode, { setLifetime: true })}
                                      className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold rkx-text-brand-accent hover:bg-amber-500/20"
                                    >
                                      Lifetime
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleResetDevice({ keyCode: k.keyCode })}
                                  className="inline-flex items-center gap-1 rounded-lg border rkx-border rkx-surface-2 px-2 py-1 text-[11px] font-semibold rkx-text-primary hover:border-cyan-500"
                                  title="Reset Device Binding"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  Reset
                                </button>
                                {k.status === 'revoked' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleReactivateKey(k.keyCode)}
                                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                                  >
                                    Restore
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleRevokeKey(k.keyCode)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/15"
                                  >
                                    <XCircle className="h-3 w-3" />
                                    Revoke
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteKey(k.keyCode)}
                                  className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25"
                                  title="Delete Key"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: AROLINKS KEY GENERATION SETTINGS */}
        {activeTab === 'arolinks' && (
          <div className="space-y-6">
            <div className="rounded-[24px] border rkx-card p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-bold rkx-text-primary">AroLinks Key Generation Settings</h2>
                  <p className="text-xs rkx-text-muted">
                    Control Ad Page Count, link rules, and default key validity.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestAroLinksApi}
                  className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-semibold rkx-text-accent"
                >
                  Test AroLinks Server API
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex items-center justify-between rounded-xl border rkx-border rkx-surface p-4">
                  <div>
                    <span className="block text-sm font-medium rkx-text-primary">Require Access Key Gate (ON/OFF)</span>
                    <span className="text-[11px] rkx-text-muted">Turn OFF to skip Key Verification page completely</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={localKey.keyVerificationRequired !== false}
                    onChange={(e) => setLocalKey({ ...localKey, keyVerificationRequired: e.target.checked })}
                    className="h-5 w-5 accent-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border rkx-border rkx-surface p-4">
                  <div>
                    <span className="block text-sm font-medium rkx-text-primary">Anti-Bot Key Verification Guard</span>
                    <span className="text-[11px] rkx-text-muted">Require browser proof-of-work &amp; block key bypass bots</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={localKey.botProtectionEnabled !== false}
                    onChange={(e) => setLocalKey({ ...localKey, botProtectionEnabled: e.target.checked })}
                    className="h-5 w-5 accent-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border rkx-border rkx-surface p-4">
                  <span className="text-sm font-medium rkx-text-primary">Enable AroLinks Integration</span>
                  <input
                    type="checkbox"
                    checked={localKey.arolinksEnabled}
                    onChange={(e) => setLocalKey({ ...localKey, arolinksEnabled: e.target.checked })}
                    className="h-5 w-5 accent-cyan-500"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border rkx-border rkx-surface p-4">
                  <span className="text-sm font-medium rkx-text-primary">Enable Key Generation</span>
                  <input
                    type="checkbox"
                    checked={localKey.keyGenerationEnabled}
                    onChange={(e) => setLocalKey({ ...localKey, keyGenerationEnabled: e.target.checked })}
                    className="h-5 w-5 accent-cyan-500"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-medium rkx-text-muted">
                  Ad Page Count (1–5 Pages or Custom)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => {
                        setLocalKey({ ...localKey, adPageCount: count });
                        setCustomPageInput(count);
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        localKey.adPageCount === count
                          ? 'border-cyan-500 bg-cyan-500/20 rkx-text-primary'
                          : 'rkx-border rkx-surface rkx-text-muted'
                      }`}
                    >
                      {count} {count === 1 ? 'Page' : 'Pages'}
                    </button>
                  ))}
                  <div className="flex items-center gap-2 ml-2">
                    <span className="text-xs rkx-text-muted">Custom:</span>
                    <input
                      type="number"
                      min={1}
                      max={15}
                      value={customPageInput}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(15, Number(e.target.value) || 1));
                        setCustomPageInput(val);
                        setLocalKey({ ...localKey, adPageCount: val });
                      }}
                      className="w-20 rounded-xl border rkx-border rkx-surface px-3 py-1.5 font-mono-tabular text-xs rkx-text-primary"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t rkx-border">
                <label className="block text-xs font-medium rkx-text-muted">
                  Default Generated Key Validity &amp; Binding
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => setLocalKey({ ...localKey, defaultDurationDays: preset.days })}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                        localKey.defaultDurationDays === preset.days
                          ? 'border-amber-500 bg-amber-500/20 rkx-text-brand-accent'
                          : 'rkx-border rkx-surface rkx-text-muted'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <div className="flex items-center gap-2 ml-2">
                    <span className="text-xs rkx-text-muted">Custom Days:</span>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={localKey.customDurationDays}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(3650, Number(e.target.value) || 1));
                        setLocalKey({ ...localKey, customDurationDays: val, defaultDurationDays: val });
                      }}
                      className="w-24 rounded-xl border rkx-border rkx-surface px-3 py-1.5 font-mono-tabular text-xs rkx-text-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <label className="flex items-center justify-between rounded-xl border rkx-border rkx-surface p-4">
                    <span className="text-xs font-medium rkx-text-primary">Single Device Binding</span>
                    <input
                      type="checkbox"
                      checked={localKey.singleDeviceBinding}
                      onChange={(e) => setLocalKey({ ...localKey, singleDeviceBinding: e.target.checked })}
                      className="h-5 w-5 accent-cyan-500"
                    />
                  </label>
                  <div className="flex items-center justify-between rounded-xl border rkx-border rkx-surface p-4">
                    <span className="text-xs font-medium rkx-text-primary">Max Activations Per Key</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={localKey.maxActivationsPerKey}
                      onChange={(e) =>
                        setLocalKey({
                          ...localKey,
                          maxActivationsPerKey: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-20 rounded-xl border rkx-border rkx-card-flat px-3 py-1.5 font-mono-tabular text-xs rkx-text-primary"
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleSaveKeySettings()}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl rkx-cta-primary px-5 py-2.5 text-xs font-bold"
              >
                <Save className="h-4 w-4" />
                Save Ad Page &amp; Key Settings
              </button>
            </div>

            <form
              onSubmit={handleSaveAroLinksCredentials}
              className="rounded-[24px] border rkx-card p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                    <Link2 className="h-4 w-4 rkx-text-accent" />
                    AroLinks API URL &amp; Token
                  </h3>
                  <p className="text-xs rkx-text-muted">
                    Enter your AroLinks API URL and API Token. Saved strictly on the server.
                  </p>
                </div>
                {hasSavedToken && (
                  <span className="font-mono-tabular text-xs text-emerald-600 dark:text-emerald-300">
                    Saved Token: {tokenPreview}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium rkx-text-muted mb-1.5">API URL</label>
                  <input
                    type="url"
                    required
                    placeholder="https://arolinks.com/api"
                    value={apiUrlInput}
                    onChange={(e) => setApiUrlInput(e.target.value)}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 text-sm rkx-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium rkx-text-muted mb-1.5">
                    API Token {hasSavedToken ? '(leave blank to keep existing)' : ''}
                  </label>
                  <input
                    type="password"
                    placeholder={hasSavedToken ? '••••••••••••••••' : 'Paste your AroLinks API token'}
                    value={apiTokenInput}
                    onChange={(e) => setApiTokenInput(e.target.value)}
                    className="w-full rounded-xl border rkx-border rkx-surface px-4 py-2.5 font-mono-tabular text-sm rkx-text-primary"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl rkx-cta-primary px-5 py-2.5 text-xs font-bold"
                >
                  <Save className="h-4 w-4" />
                  Save API URL &amp; Token
                </button>
                <button
                  type="button"
                  onClick={handleTestAroLinksApi}
                  className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold rkx-text-accent"
                >
                  Test Connection
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 5: FREE ACCESS MANAGEMENT */}
        {activeTab === 'free_access' && (
          <div className="space-y-6">
            <form
              onSubmit={handleGrantFreeAccess}
              className="rounded-[24px] border rkx-card p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold rkx-text-primary flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-emerald-500" />
                Manual Device ID Free Access
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Device ID</label>
                  <input
                    type="text"
                    placeholder="RKXDEV_..."
                    value={freeDeviceId}
                    onChange={(e) => setFreeDeviceId(e.target.value)}
                    className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 font-mono-tabular text-xs rkx-text-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs rkx-text-muted mb-1">Expiry Date (Leave empty for Lifetime)</label>
                  <input
                    type="datetime-local"
                    value={freeExpiry}
                    onChange={(e) => setFreeExpiry(e.target.value)}
                    className="w-full rounded-xl border rkx-border rkx-surface px-3.5 py-2.5 text-xs rkx-text-primary"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-xl rkx-cta-primary px-4 py-2.5 text-xs font-bold"
                  >
                    Grant Free Access
                  </button>
                </div>
              </div>
            </form>

            <div className="rounded-[24px] border rkx-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-bold rkx-text-primary">Device Access History</h3>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 rkx-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search Device ID..."
                    value={searchDevice}
                    onChange={(e) => setSearchDevice(e.target.value)}
                    className="rounded-xl border rkx-border rkx-surface pl-8 pr-4 py-2 font-mono-tabular text-xs rkx-text-primary"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                {filteredActivations.length === 0 ? (
                  <p className="text-xs rkx-text-muted">No matching device access records.</p>
                ) : (
                  filteredActivations.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-xl border rkx-border rkx-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <p className="font-mono-tabular font-semibold rkx-text-primary">{act.deviceId}</p>
                        <p className="text-[11px] rkx-text-muted">
                          Type: {act.accessType === 'free_access' ? 'Free Access' : `Key (${act.keyCode})`} · Status:{' '}
                          <span className={act.status === 'active' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {act.status}
                          </span>{' '}
                          · Expires: {act.expiresAt ? new Date(act.expiresAt).toLocaleString() : 'Lifetime'}
                        </p>
                      </div>
                      {act.status === 'active' && (
                        <div className="flex items-center gap-2">
                          {act.accessType === 'free_access' ? (
                            <button
                              type="button"
                              onClick={() => handleRevokeFreeAccess(act.deviceId)}
                              className="rounded-xl border border-rose-500/40 px-3 py-1.5 text-xs text-rose-600 dark:text-rose-300"
                            >
                              Revoke Free Access
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResetDevice({ deviceId: act.deviceId })}
                              className="rounded-xl border rkx-border px-3 py-1.5 text-xs rkx-text-accent"
                            >
                              Reset Device
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: SESSIONS & AUDIT LOGS */}
        {activeTab === 'history' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-[24px] border rkx-card p-6 space-y-4">
              <h3 className="font-display text-base font-bold rkx-text-primary flex items-center gap-2">
                <Activity className="h-4 w-4 rkx-text-accent" />
                Key Generation Sessions
              </h3>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {sessions.length === 0 ? (
                  <p className="text-xs rkx-text-muted">No generation sessions recorded yet.</p>
                ) : (
                  sessions.map((s) => (
                    <div key={s.sessionId} className="rounded-xl border rkx-border rkx-surface p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tabular rkx-text-brand-accent">{s.sessionId}</span>
                        <span className="inline-flex items-center gap-1 font-semibold rkx-text-accent">
                          <CheckCircle2 className="h-3 w-3" />
                          {s.status} ({s.completedSteps}/{s.requiredSteps})
                        </span>
                      </div>
                      <p className="font-mono-tabular text-[11px] rkx-text-muted">Device: {s.deviceId}</p>
                      {s.issuedKeyCode && (
                        <p className="font-mono-tabular text-[11px] text-emerald-600 dark:text-emerald-300">Issued: {s.issuedKeyCode}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-[24px] border rkx-card p-6 space-y-4">
              <h3 className="font-display text-base font-bold rkx-text-primary flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 rkx-text-brand-accent" />
                Audit Logs
              </h3>
              <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
                {auditLogs.length === 0 ? (
                  <p className="text-xs rkx-text-muted">No audit entries yet.</p>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="rounded-xl border rkx-border rkx-surface p-3.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold rkx-text-primary">{log.action}</span>
                        <span className="font-mono-tabular text-[11px] rkx-text-muted">
                          {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[11px] rkx-text-muted">{log.detail}</p>
                      <p className="font-mono-tabular text-[11px] rkx-text-muted">
                        Actor: {log.actor} · Target: {log.targetId}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
