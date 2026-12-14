import type { SyntheticEvent } from 'react';

export const DEFAULT_LOGO_URL = '/assets/raavankingx-logo.jpg';
export const DEFAULT_BANNER_URL = '/assets/raavankingx-hero.jpg';

export function handleLogoError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (!img.dataset.fallbackApplied) {
    img.dataset.fallbackApplied = '1';
    img.src = DEFAULT_LOGO_URL;
  }
}

export function handleBannerError(e: SyntheticEvent<HTMLImageElement>) {
  const img = e.currentTarget;
  if (!img.dataset.fallbackApplied) {
    img.dataset.fallbackApplied = '1';
    img.src = DEFAULT_BANNER_URL;
  }
}

/**
 * Validates user-configurable link URLs before binding them to HTML href attributes.
 * Blocks javascript:, data:, vbscript:, and malformed schemes while preserving
 * https://, http://, root-relative (/), and in-page (#) links.
 */
export function safeHref(rawUrl: string | null | undefined): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return undefined;
  if (trimmed.startsWith('#')) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}
