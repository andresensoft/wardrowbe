import { DEFAULT_THEME, SUPPORTED_THEMES, THEME_LAYOUTS } from '@/lib/generated/themes';

export { DEFAULT_THEME, SUPPORTED_THEMES, THEME_LAYOUTS };

export type ColorTheme = (typeof SUPPORTED_THEMES)[number];

export type LayoutPart = keyof typeof THEME_LAYOUTS;
export type Layout = { [Part in LayoutPart]: (typeof THEME_LAYOUTS)[Part][number] };

export const LAYOUT_PARTS = Object.keys(THEME_LAYOUTS) as LayoutPart[];

const CLASSIC: Layout = { home: 'cards', closet: 'cards', navigation: 'tabs' };

/** The views each theme comes with. A user can swap any of them. */
export const LAYOUT_OF_THEME: Record<ColorTheme, Layout> = {
  original: CLASSIC,
  bordeaux: CLASSIC,
  sage: CLASSIC,
  midnight: CLASSIC,
  magazine: { home: 'magazine', closet: 'large', navigation: 'text' },
  boutique: { home: 'boutique', closet: 'rail', navigation: 'pill' },
  stack: { home: 'stack', closet: 'grid', navigation: 'thumb' },
  compact: { home: 'plan', closet: 'list', navigation: 'tabs' },
};

export const MODES = ['light', 'dark', 'system'] as const;

export const ACCENT_PRESETS = [
  { name: 'berry', hex: '#b0306a' },
  { name: 'terracotta', hex: '#b9532f' },
  { name: 'mustard', hex: '#d9a514' },
  { name: 'fir', hex: '#2f7a55' },
  { name: 'petrol', hex: '#1f7f8c' },
  { name: 'lavender', hex: '#8b74c9' },
] as const;

export interface Appearance {
  theme: ColorTheme;
  /** Lowercase #rrggbb, or null for the theme's own accent. */
  accent: string | null;
  /** The views picked over the theme's own. */
  layout: Partial<Layout>;
}

export const APPEARANCE_COOKIE = 'WARDROWBE_APPEARANCE';
const APPEARANCE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const HEX_COLOR = /^#[0-9a-f]{6}$/;

// Unknown values fall back to the default because the cookie is editable and the backend may be
// older or newer than this frontend.
export function toAppearance(theme: unknown, accent: unknown, layout?: unknown): Appearance {
  const hex = typeof accent === 'string' ? accent.toLowerCase() : '';
  return {
    theme: SUPPORTED_THEMES.find((id) => id === theme) ?? DEFAULT_THEME,
    accent: HEX_COLOR.test(hex) ? hex : null,
    layout: toLayoutChoice(layout),
  };
}

function toLayoutChoice(value: unknown): Partial<Layout> {
  if (typeof value !== 'object' || value === null) return {};
  const picked = value as Record<string, unknown>;
  return Object.fromEntries(
    LAYOUT_PARTS.filter((part) => (THEME_LAYOUTS[part] as readonly unknown[]).includes(picked[part])).map((part) => [
      part,
      picked[part],
    ]),
  );
}

export function resolveLayout({ theme, layout }: Appearance): Layout {
  return { ...LAYOUT_OF_THEME[theme], ...layout };
}

export function parseAppearance(cookie: string | undefined): Appearance {
  const [theme, hex, views] = (cookie ?? '').split('.');
  const picked = (views ?? '').split('-');
  return toAppearance(
    theme,
    hex ? `#${hex}` : null,
    Object.fromEntries(LAYOUT_PARTS.map((part, index) => [part, picked[index]])),
  );
}

// "theme", "theme.b0306a" or "theme..boutique--pill": accent and views only when picked.
export function serializeAppearance({ theme, accent, layout }: Appearance): string {
  const views = LAYOUT_PARTS.map((part) => layout[part] ?? '').join('-');
  const parts = [theme, accent?.slice(1) ?? '', Object.keys(layout).length > 0 ? views : ''];
  return parts.join('.').replace(/\.+$/, '');
}

type Hsl = readonly [hue: number, saturation: number, lightness: number];

export function hexToHsl(hex: string): Hsl {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (delta === 0) return [0, 0, lightness * 100];

  let hue: number;
  if (max === r) hue = ((g - b) / delta + 6) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return [hue * 60, (delta / (1 - Math.abs(2 * lightness - 1))) * 100, lightness * 100];
}

function luminance([hue, saturation, lightness]: Hsl): number {
  const l = lightness / 100;
  const amplitude = (saturation / 100) * Math.min(l, 1 - l);
  const [r, g, b] = [0, 8, 4].map((offset) => {
    const k = (offset + hue / 30) % 12;
    const channel = l - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(a: Hsl, b: Hsl): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

// The surface an accent has to stand out from: at least as dark as the light background and card,
// and at least as light as the dark ones. tests/themes.test.ts checks every theme.
const SURFACES: { light: Hsl; dark: Hsl } = { light: [36, 40, 94], dark: [223, 36, 13] };
const SURFACES_OF_THEME: Partial<Record<ColorTheme, typeof SURFACES>> = {
  magazine: { light: [30, 19, 93], dark: [315, 6, 13] },
  boutique: { light: [31, 40, 89], dark: [21, 18, 16] },
  stack: { light: [42, 100, 67], dark: [264, 34, 26] },
};

const WHITE: Hsl = [0, 0, 100];

const cssValue = ([hue, saturation, lightness]: Hsl) =>
  `${hue.toFixed(1)} ${saturation.toFixed(1)}% ${lightness.toFixed(1)}%`;

// Only the lightness moves, so the result still reads as the colour the user picked.
function readableOn(surface: Hsl, [hue, saturation, lightness]: Hsl, ratio: number, step: 1 | -1): Hsl {
  let adjusted = lightness;
  while (contrast([hue, saturation, adjusted], surface) < ratio && adjusted > 0 && adjusted < 100) {
    adjusted = Math.max(0, Math.min(100, adjusted + step));
  }
  return [hue, saturation, adjusted];
}

function accentVariables(hex: string, mode: 'light' | 'dark', theme: ColorTheme): Record<string, string> {
  const [hue, saturation, rawLightness] = hexToHsl(hex);
  // Kept off both ends so that pure white and pure black can still be adjusted.
  const picked: Hsl = [hue, saturation, Math.max(1, Math.min(99, rawLightness))];
  const dark = mode === 'dark';
  const surface = (SURFACES_OF_THEME[theme] ?? SURFACES)[mode];
  const step = dark ? 1 : -1;

  const primary = readableOn(surface, picked, dark ? 5.2 : 4.6, step);
  const ink: Hsl = [hue, Math.min(saturation, 30), 9];
  const tint: Hsl = [hue, Math.min(saturation, dark ? 28 : 50), dark ? 20 : 92];

  const variables = {
    primary,
    'primary-foreground': contrast(primary, WHITE) >= contrast(primary, ink) ? WHITE : ink,
    accent: tint,
    'accent-foreground': readableOn(tint, picked, 7, step),
    heading: readableOn(surface, picked, 7, step),
  };
  return Object.fromEntries(
    Object.entries(variables).map(([name, value]) => [`--custom-${mode}-${name}`, cssValue(value)]),
  );
}

/** What <html> carries for an appearance: themes.css does the rest. */
export function appearanceAttributes({ theme, accent }: Pick<Appearance, 'theme' | 'accent'>): {
  attributes: { 'data-color-theme': ColorTheme; 'data-accent'?: string };
  style: Record<string, string>;
} {
  if (!accent) return { attributes: { 'data-color-theme': theme }, style: {} };
  return {
    attributes: { 'data-color-theme': theme, 'data-accent': accent },
    style: { ...accentVariables(accent, 'light', theme), ...accentVariables(accent, 'dark', theme) },
  };
}

/** Applies an appearance to the open page and remembers it for the next server render. */
export function applyAppearance(appearance: Appearance): void {
  const root = document.documentElement;
  const { attributes, style } = appearanceAttributes(appearance);

  root.dataset.colorTheme = attributes['data-color-theme'];
  if (appearance.accent) root.dataset.accent = appearance.accent;
  else delete root.dataset.accent;
  for (const [name, value] of Object.entries(style)) root.style.setProperty(name, value);

  document.cookie = `${APPEARANCE_COOKIE}=${serializeAppearance(appearance)};path=/;max-age=${APPEARANCE_COOKIE_MAX_AGE};SameSite=Lax`;
}
