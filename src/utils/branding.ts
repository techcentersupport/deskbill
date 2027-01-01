import type { BusinessProfile } from '../types';
import defaultLogoAsset from '../assets/images/deskbill_default_logo_1798830255124.jpg';

export const DEFAULT_BRAND_COLOR = '#1d4ed8';
export const DEFAULT_APP_NAME = 'DeskBill';
export const DEFAULT_LOGO_URL = defaultLogoAsset;

const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

export function normalizeHexColor(value: string | undefined, fallback = DEFAULT_BRAND_COLOR): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (HEX_REGEX.test(withHash)) return withHash.toLowerCase();
  return fallback;
}

export function isValidHexColor(value: string): boolean {
  const trimmed = value.trim();
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  return HEX_REGEX.test(withHash);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

export function getReadableTextOnColor(hex: string): '#ffffff' | '#111827' {
  const { r, g, b } = hexToRgb(hex);
  const linear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  return luminance > 0.45 ? '#111827' : '#ffffff';
}

export function getDarkerShade(hex: string, factor = 0.16): string {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.18) {
    // Lighten slightly on very dark colors so hover remains visible
    return rgbToHex(r + (255 - r) * 0.14, g + (255 - g) * 0.14, b + (255 - b) * 0.14);
  }
  return rgbToHex(r * (1 - factor), g * (1 - factor), b * (1 - factor));
}

export function getSoftTint(hex: string, alpha = 0.1): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getSafeLogoUrl(url: string | undefined): string {
  if (!url) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(url)) {
    return url;
  }
  return '';
}

export function getEffectiveLogoUrl(profile: Pick<BusinessProfile, 'logoDataUrl'>): string {
  return getSafeLogoUrl(profile.logoDataUrl) || DEFAULT_LOGO_URL;
}

export function getDisplayBrandName(profile: Pick<BusinessProfile, 'appBrandName' | 'fullName'>): string {
  return profile.appBrandName?.trim() || profile.fullName?.trim() || DEFAULT_APP_NAME;
}

export function applyBrandTheme(colorHex: string, brandName?: string): void {
  if (typeof document === 'undefined') return;
  const color = normalizeHexColor(colorHex);
  const hover = getDarkerShade(color);
  const tint = getSoftTint(color, 0.1);
  const fg = getReadableTextOnColor(color);
  const root = document.documentElement;

  root.style.setProperty('--brand-color', color);
  root.style.setProperty('--brand-hover', hover);
  root.style.setProperty('--brand-tint', tint);
  root.style.setProperty('--brand-fg', fg);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', color);
  }

  const label = brandName?.trim() || DEFAULT_APP_NAME;
  document.title = label === DEFAULT_APP_NAME ? 'DeskBill — Local Invoice Generator' : `${label} — Invoices`;
}
