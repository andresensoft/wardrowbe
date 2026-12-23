import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  APPEARANCE_COOKIE,
  LAYOUT_OF_DESIGN,
  SUPPORTED_THEMES,
  THEME_CORNERS_CHOICES,
  THEME_FONT_CHOICES,
  appearanceAttributes,
  applyAppearance,
  contrast,
  hexToHsl,
  parseAppearance,
  resolveLayout,
  serializeAppearance,
  toAppearance,
  type Appearance,
} from '@/lib/themes';

const DEFAULTS: Appearance = {
  design: 'standard',
  color: 'original',
  font: 'clear',
  corners: 'slight',
  accent: null,
  layout: {},
};

const APP = resolve(__dirname, '..', 'app');
const css = ['globals.css', 'themes.css'].map((file) => readFileSync(resolve(APP, file), 'utf8')).join('\n');

type Hsl = [number, number, number];

function variables(theme: string, mode: 'light' | 'dark'): Record<string, string> {
  const selector = `${mode === 'dark' ? '.dark ' : ''}[data-color-theme='${theme}']`;
  const rules = Array.from(css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g));
  for (const [, selectors, body] of rules) {
    if (!selectors.split(',').some((s) => s.trim() === selector)) continue;
    return Object.fromEntries(Array.from(body.matchAll(/--([\w-]+):\s*([^;]+);/g)).map(([, name, value]) => [name, value]));
  }
  throw new Error(`no block for ${selector}`);
}

const hsl = (value: string) => value.split(' ').map(parseFloat) as Hsl;
const MODES = ['light', 'dark'] as const;
const CASES = SUPPORTED_THEMES.flatMap((theme) => MODES.map((mode) => [theme, mode] as const));

// Shadcn's stock palette, kept as it was, is a hair under 4.5 for muted text on muted surfaces.
const TEXT_PAIRS: Array<[string, string, number]> = [
  ['foreground', 'background', 7],
  ['card-foreground', 'card', 7],
  ['popover-foreground', 'popover', 7],
  ['muted-foreground', 'background', 4.5],
  ['muted-foreground', 'card', 4.5],
  ['muted-foreground', 'muted', 4.3],
  ['primary-foreground', 'primary', 4.5],
  ['primary', 'background', 4.5],
  ['primary', 'card', 4.5],
  ['secondary-foreground', 'secondary', 4.5],
  ['accent-foreground', 'accent', 4.5],
  ['heading', 'background', 4.5],
];

describe('theme stylesheets', () => {
  it.each(CASES)('%s %s sets every colour the original does', (theme, mode) => {
    const inherited = ['destructive', 'destructive-foreground'];
    const expected = Object.keys(variables('original', mode)).filter((name) => !inherited.includes(name));
    expect(Object.keys(variables(theme, mode))).toEqual(expect.arrayContaining(expected));
  });

  it.each(CASES)('%s %s keeps text readable', (theme, mode) => {
    const colors = variables(theme, mode);
    for (const [text, surface, ratio] of TEXT_PAIRS) {
      expect(contrast(hsl(colors[text]), hsl(colors[surface])), `${text} on ${surface}`).toBeGreaterThanOrEqual(ratio);
    }
  });
});

describe('custom accents', () => {
  const EXTREMES = ['#ffffff', '#000000', '#808080', '#ffff00', '#0000ff', '#00ff00', '#ff0000'];

  const USUAL = ['#b0306a', '#b9532f', '#d9a514', '#2f7a55', '#1f7f8c', '#8b74c9'];

  it.each([...USUAL, ...EXTREMES])('%s is readable on every theme', (accent) => {
    for (const [theme, mode] of CASES) {
      const surfaces = variables(theme, mode);
      const { style } = appearanceAttributes({ ...DEFAULTS, color: theme, accent });
      const custom = (name: string) => hsl(style[`--custom-${mode}-${name}`]);
      const label = (name: string) => `${name} on ${theme} ${mode}`;

      for (const surface of ['background', 'card'] as const) {
        expect(contrast(custom('primary'), hsl(surfaces[surface])), label('primary')).toBeGreaterThanOrEqual(4.5);
        expect(contrast(custom('heading'), hsl(surfaces[surface])), label('heading')).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(custom('primary-foreground'), custom('primary')), label('button')).toBeGreaterThanOrEqual(4.5);
      expect(contrast(custom('accent-foreground'), custom('accent')), label('chip')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('converts hex to hsl', () => {
    expect(hexToHsl('#ff0000')).toEqual([0, 100, 50]);
    expect(hexToHsl('#808080')[1]).toBe(0);
    expect(hexToHsl('#0000ff')[0]).toBe(240);
  });
});

describe('fonts and corners', () => {
  it.each([
    ...THEME_FONT_CHOICES.flatMap((id) => [[`data-font='${id}'`, '--font-heading'], [`data-font='${id}'`, '--font-body']]),
    ...THEME_CORNERS_CHOICES.map((id) => [`data-corners='${id}'`, '--radius']),
  ])('[%s] sets %s', (attribute, name) => {
    const block = css.slice(css.indexOf(`[${attribute}] {`)).split('}')[0];
    expect(block).toContain(`[${attribute}] {`);
    expect(block).toContain(`${name}:`);
  });
});

describe('appearance cookie', () => {
  it.each([
    { ...DEFAULTS, color: 'sage' },
    { ...DEFAULTS, design: 'boutique', color: 'bordeaux', font: 'classic', corners: 'extra', accent: '#d9a514' },
    { ...DEFAULTS, color: 'bordeaux', layout: { home: 'boutique', navigation: 'pill' } },
    { ...DEFAULTS, design: 'mosaic', font: 'timeless', layout: { home: 'cards', outfits: 'cards' } },
    { ...DEFAULTS, design: 'stack', accent: '#d9a514', layout: { closet: 'rail' } },
  ] satisfies Appearance[])('round-trips %o', (appearance) => {
    expect(parseAppearance(serializeAppearance(appearance))).toEqual(appearance);
  });

  // The last ones are what earlier versions wrote.
  it.each([
    undefined,
    '',
    'neon',
    'neon.red.neon.neon.neon.neon-tabs-list',
    'original.12345',
    'original.123456;x',
    'magazine',
    'original..boutique--pill',
  ])('falls back to the defaults for %s', (cookie) => {
    expect(parseAppearance(cookie)).toEqual(DEFAULTS);
  });

  it('reads a profile from a backend without themes as the default', () => {
    expect(toAppearance({})).toEqual(DEFAULTS);
    expect(toAppearance(undefined)).toEqual(DEFAULTS);
  });

  it('keeps the views it knows and drops the rest', () => {
    const theme_layout = { home: 'plan', closet: 'neon', navigation: null, other: 'tabs' };
    expect(toAppearance({ theme_layout }).layout).toEqual({ home: 'plan' });
  });
});

describe('layout', () => {
  it('comes from the design, with the picked views on top', () => {
    expect(resolveLayout({ design: 'boutique', layout: {} })).toEqual(LAYOUT_OF_DESIGN.boutique);
    expect(resolveLayout({ design: 'standard', layout: { closet: 'rail' } })).toEqual({
      home: 'cards',
      closet: 'rail',
      navigation: 'tabs',
      outfits: 'cards',
      motion: 'shuffle',
    });
  });
});

describe('applyAppearance', () => {
  const root = document.documentElement;

  beforeEach(() => applyAppearance(DEFAULTS));

  it('sets the style, the accent and the cookie', () => {
    applyAppearance({ ...DEFAULTS, color: 'midnight', font: 'book', corners: 'extra', accent: '#b0306a' });

    expect(root.dataset).toMatchObject({ colorTheme: 'midnight', font: 'book', corners: 'extra', accent: '#b0306a' });
    expect(root.style.getPropertyValue('--custom-dark-primary')).not.toBe('');
    expect(document.cookie).toContain(`${APPEARANCE_COOKIE}=midnight.b0306a.standard.book.extra`);
  });

  it('drops the accent again', () => {
    applyAppearance({ ...DEFAULTS, color: 'sage', accent: '#b0306a' });
    applyAppearance({ ...DEFAULTS, color: 'sage' });

    expect(root.dataset.accent).toBeUndefined();
    expect(document.cookie).toMatch(new RegExp(`${APPEARANCE_COOKIE}=sage\\.\\.standard\\.clear\\.slight(;|$)`));
  });
});
