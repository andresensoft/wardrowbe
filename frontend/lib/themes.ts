import {
  DEFAULT_CORNERS,
  DEFAULT_DESIGN,
  DEFAULT_FONT,
  DEFAULT_THEME,
  SUPPORTED_THEMES,
  THEME_CORNERS_CHOICES,
  THEME_DESIGN_CHOICES,
  THEME_FONT_CHOICES,
  THEME_LAYOUTS,
} from '@/lib/generated/themes';

export { SUPPORTED_THEMES, THEME_CORNERS_CHOICES, THEME_DESIGN_CHOICES, THEME_FONT_CHOICES, THEME_LAYOUTS };

export type ColorTheme = (typeof SUPPORTED_THEMES)[number];
export type Design = (typeof THEME_DESIGN_CHOICES)[number];
export type FontStyle = (typeof THEME_FONT_CHOICES)[number];
export type Corners = (typeof THEME_CORNERS_CHOICES)[number];

export type LayoutPart = keyof typeof THEME_LAYOUTS;
export type Layout = { [Part in LayoutPart]: (typeof THEME_LAYOUTS)[Part][number] };

/** Areas of the app, each with a view of its own. */
export type AreaPart = Exclude<LayoutPart, 'motion'>;

export const LAYOUT_PARTS = Object.keys(THEME_LAYOUTS) as LayoutPart[];

/** The views each design comes with. A user can swap any of them. */
export const LAYOUT_OF_DESIGN: Record<Design, Layout> = {
  standard: { home: 'cards', closet: 'cards', navigation: 'tabs', outfits: 'cards', motion: 'shuffle' },
  magazine: { home: 'magazine', closet: 'large', navigation: 'text', outfits: 'cards', motion: 'shuffle' },
  boutique: { home: 'boutique', closet: 'rail', navigation: 'pill', outfits: 'cards', motion: 'shuffle' },
  stack: { home: 'stack', closet: 'grid', navigation: 'thumb', outfits: 'cards', motion: 'shuffle' },
  compact: { home: 'plan', closet: 'list', navigation: 'tabs', outfits: 'cards', motion: 'shuffle' },
  mosaic: { home: 'mosaic', closet: 'gallery', navigation: 'profile', outfits: 'gallery', motion: 'shuffle' },
};

export interface Style {
  color: ColorTheme;
  font: FontStyle;
  corners: Corners;
}

/** The style each design was drawn with, which comes with it until the user picks another. */
export const STYLE_OF_DESIGN: Record<Design, Style> = {
  standard: { color: 'original', font: 'clear', corners: 'slight' },
  magazine: { color: 'cherry', font: 'fashion', corners: 'square' },
  boutique: { color: 'sand', font: 'elegant', corners: 'slight' },
  stack: { color: 'sunshine', font: 'soft', corners: 'extra' },
  compact: { color: 'cobalt', font: 'clear', corners: 'round' },
  mosaic: { color: 'salon', font: 'salon', corners: 'square' },
};

export const MODES = ['light', 'dark', 'system'] as const;

export interface Appearance extends Style {
  design: Design;
  /** Lowercase #rrggbb, or null for the accent of the colour theme. */
  accent: string | null;
  /** The views picked over the design's own. */
  layout: Partial<Layout>;
}

/** The fields of the profile that hold the appearance. */
export interface StoredAppearance {
  color_theme?: unknown;
  accent_color?: unknown;
  theme_design?: unknown;
  theme_font?: unknown;
  theme_corners?: unknown;
  theme_layout?: unknown;
}

export const APPEARANCE_COOKIE = 'WARDROWBE_APPEARANCE';
const APPEARANCE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const HEX_COLOR = /^#[0-9a-f]{6}$/;

function oneOf<T extends string>(choices: readonly T[], value: unknown, fallback: T): T {
  return choices.find((choice) => choice === value) ?? fallback;
}

// Unknown values fall back to the default because the cookie is editable and the backend may be
// older or newer than this frontend.
export function toAppearance(stored: StoredAppearance = {}): Appearance {
  const hex = typeof stored.accent_color === 'string' ? stored.accent_color.toLowerCase() : '';
  return {
    design: oneOf(THEME_DESIGN_CHOICES, stored.theme_design, DEFAULT_DESIGN),
    color: oneOf(SUPPORTED_THEMES, stored.color_theme, DEFAULT_THEME),
    font: oneOf(THEME_FONT_CHOICES, stored.theme_font, DEFAULT_FONT),
    corners: oneOf(THEME_CORNERS_CHOICES, stored.theme_corners, DEFAULT_CORNERS),
    accent: HEX_COLOR.test(hex) ? hex : null,
    layout: toLayoutChoice(stored.theme_layout),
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

export function resolveLayout({ design, layout }: Pick<Appearance, 'design' | 'layout'>): Layout {
  return { ...LAYOUT_OF_DESIGN[design], ...layout };
}

export function parseAppearance(cookie: string | undefined): Appearance {
  const [color, hex, design, font, corners, views] = (cookie ?? '').split('.');
  const picked = (views ?? '').split('-');
  return toAppearance({
    color_theme: color,
    accent_color: hex ? `#${hex}` : null,
    theme_design: design,
    theme_font: font,
    theme_corners: corners,
    theme_layout: Object.fromEntries(LAYOUT_PARTS.map((part, index) => [part, picked[index]])),
  });
}

// "sage.b0306a.boutique.book.round.magazine--pill": accent and views are empty unless picked.
export function serializeAppearance({ color, accent, design, font, corners, layout }: Appearance): string {
  const views = Object.keys(layout).length > 0 ? LAYOUT_PARTS.map((part) => layout[part] ?? '').join('-').replace(/-+$/, '') : '';
  return [color, accent?.slice(1) ?? '', design, font, corners, views].join('.').replace(/\.$/, '');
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
  cherry: { light: [30, 19, 93], dark: [315, 6, 13] },
  sand: { light: [31, 40, 89], dark: [21, 18, 16] },
  sunshine: { light: [42, 100, 67], dark: [264, 34, 26] },
  salon: { light: [36, 50, 83], dark: [25, 34, 23] },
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
export function appearanceAttributes({
  design,
  color,
  font,
  corners,
  accent,
}: Style & Pick<Appearance, 'design' | 'accent'>): {
  attributes: {
    'data-design': Design;
    'data-color-theme': ColorTheme;
    'data-font': FontStyle;
    'data-corners': Corners;
    'data-accent'?: string;
  };
  style: Record<string, string>;
} {
  const attributes = { 'data-design': design, 'data-color-theme': color, 'data-font': font, 'data-corners': corners };
  if (!accent) return { attributes, style: {} };
  return {
    attributes: { ...attributes, 'data-accent': accent },
    style: { ...accentVariables(accent, 'light', color), ...accentVariables(accent, 'dark', color) },
  };
}

/** Applies an appearance to the open page and remembers it for the next server render. */
export function applyAppearance(appearance: Appearance): void {
  const root = document.documentElement;
  const { attributes, style } = appearanceAttributes(appearance);

  if (!appearance.accent) root.removeAttribute('data-accent');
  for (const [name, value] of Object.entries(attributes)) root.setAttribute(name, value);
  for (const [name, value] of Object.entries(style)) root.style.setProperty(name, value);

  document.cookie = `${APPEARANCE_COOKIE}=${serializeAppearance(appearance)};path=/;max-age=${APPEARANCE_COOKIE_MAX_AGE};SameSite=Lax`;
}

/** A design just as it was drawn. The movement of the tiles is a matter of comfort, not of looks, so it stays. */
export function designAsDrawn(design: Design, { motion }: Partial<Layout> = {}) {
  const { color, font, corners } = STYLE_OF_DESIGN[design];
  return {
    theme_design: design,
    color_theme: color,
    accent_color: null,
    theme_font: font,
    theme_corners: corners,
    theme_layout: motion ? { motion } : null,
  };
}

/** Whether the user picked nothing apart from the design. */
export function isAsDrawn({ design, color, font, corners, accent, layout }: Appearance): boolean {
  const style = STYLE_OF_DESIGN[design];
  return (
    accent === null &&
    color === style.color &&
    font === style.font &&
    corners === style.corners &&
    Object.keys(layout).every((part) => part === 'motion')
  );
}
