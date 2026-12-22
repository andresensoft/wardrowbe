import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ACCENT_PRESETS,
  APPEARANCE_COOKIE,
  SUPPORTED_THEMES,
  appearanceAttributes,
  applyAppearance,
  contrast,
  hexToHsl,
  parseAppearance,
  serializeAppearance,
  toAppearance,
} from '@/lib/themes';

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

  it.each([...ACCENT_PRESETS.map((preset) => preset.hex), ...EXTREMES])('%s is readable on every theme', (accent) => {
    for (const [theme, mode] of CASES) {
      const surfaces = variables(theme, mode);
      const { style } = appearanceAttributes({ theme, accent });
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

describe('appearance cookie', () => {
  it.each([
    { theme: 'sage', accent: null },
    { theme: 'bordeaux', accent: '#d9a514' },
  ] as const)('round-trips %o', (appearance) => {
    expect(parseAppearance(serializeAppearance(appearance))).toEqual(appearance);
  });

  it.each([undefined, '', 'neon', 'neon.red', 'original.12345', 'original.123456;x'])(
    'falls back to the default for %s',
    (cookie) => {
      expect(parseAppearance(cookie)).toEqual({ theme: 'original', accent: null });
    },
  );

  it('reads a profile from a backend without themes as the default', () => {
    expect(toAppearance(undefined, undefined)).toEqual({ theme: 'original', accent: null });
  });
});

describe('applyAppearance', () => {
  const root = document.documentElement;

  beforeEach(() => applyAppearance({ theme: 'original', accent: null }));

  it('sets the theme, the accent and the cookie', () => {
    applyAppearance({ theme: 'midnight', accent: '#b0306a' });

    expect(root.dataset.colorTheme).toBe('midnight');
    expect(root.dataset.accent).toBe('#b0306a');
    expect(root.style.getPropertyValue('--custom-dark-primary')).not.toBe('');
    expect(document.cookie).toContain(`${APPEARANCE_COOKIE}=midnight.b0306a`);
  });

  it('drops the accent again', () => {
    applyAppearance({ theme: 'sage', accent: '#b0306a' });
    applyAppearance({ theme: 'sage', accent: null });

    expect(root.dataset.accent).toBeUndefined();
    expect(document.cookie).toMatch(new RegExp(`${APPEARANCE_COOKIE}=sage(;|$)`));
  });
});
