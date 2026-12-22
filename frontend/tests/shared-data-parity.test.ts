import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, LOCALE_METADATA, SUPPORTED_LOCALES } from '@/lib/i18n/locales';
import { PREFERENCE_DEFAULTS } from '@/lib/generated/preference-defaults';
import * as generated from '@/lib/generated/themes';
import {
  AVOID_REPEAT_DAYS,
  RATING_MAX,
  RATING_MIN,
  STYLE_SCORE,
  TEMPERATURE_THRESHOLDS_CELSIUS,
} from '@/lib/generated/scales';
import { DEFAULT_STYLE_PROFILE } from '@/lib/preferences';
import { RATING_STARS } from '@/lib/rating';

const DATA_DIR = resolve(__dirname, '..', '..', 'backend', 'app', 'data');
const MESSAGES_DIR = resolve(__dirname, '..', 'messages');
const readData = (name: string) => JSON.parse(readFileSync(join(DATA_DIR, name), 'utf8'));

describe('locale codes', () => {
  const locales = readData('locales.json') as { default: string; supported: string[] };

  it('come from the backend locales file in picker order', () => {
    expect([...SUPPORTED_LOCALES]).toEqual(locales.supported);
    expect(DEFAULT_LOCALE).toBe(locales.default);
  });

  it('each have metadata and a messages directory', () => {
    const dirs = readdirSync(MESSAGES_DIR).filter((d) => statSync(join(MESSAGES_DIR, d)).isDirectory());
    expect(Object.keys(LOCALE_METADATA).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    expect(dirs.sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });
});

describe('themes', () => {
  it('come from the backend themes file in gallery order', () => {
    const themes = readData('themes.json') as {
      default: string;
      supported: string[];
      designs: { default: string; supported: string[] };
      fonts: { default: string; supported: string[] };
      corners: { default: string; supported: string[] };
      layouts: Record<string, string[]>;
    };
    expect(generated.SUPPORTED_THEMES).toEqual(themes.supported);
    expect(generated.DEFAULT_THEME).toBe(themes.default);
    expect(generated.THEME_DESIGN_CHOICES).toEqual(themes.designs.supported);
    expect(generated.DEFAULT_DESIGN).toBe(themes.designs.default);
    expect(generated.THEME_FONT_CHOICES).toEqual(themes.fonts.supported);
    expect(generated.DEFAULT_FONT).toBe(themes.fonts.default);
    expect(generated.THEME_CORNERS_CHOICES).toEqual(themes.corners.supported);
    expect(generated.DEFAULT_CORNERS).toBe(themes.corners.default);
    expect(generated.THEME_LAYOUTS).toEqual(themes.layouts);
  });
});

describe('scales', () => {
  const scales = readData('scales.json');

  it('come from the backend scales file', () => {
    expect(RATING_MIN).toBe(scales.rating.min);
    expect(RATING_MAX).toBe(scales.rating.max);
    expect(TEMPERATURE_THRESHOLDS_CELSIUS).toEqual(scales.temperature_thresholds_celsius);
    expect(AVOID_REPEAT_DAYS).toEqual(scales.avoid_repeat_days);
    expect(STYLE_SCORE).toEqual(scales.style_score);
  });

  it('render one star per rating step', () => {
    expect(RATING_STARS[0]).toBe(RATING_MIN);
    expect(RATING_STARS[RATING_STARS.length - 1]).toBe(RATING_MAX);
    expect(RATING_STARS).toHaveLength(RATING_MAX - RATING_MIN + 1);
  });
});

describe('preference defaults', () => {
  it('come from the backend preference defaults file', () => {
    expect(PREFERENCE_DEFAULTS).toEqual(readData('preference_defaults.json'));
  });

  it('start every style dimension at the style scale default', () => {
    expect(Object.values(DEFAULT_STYLE_PROFILE)).toEqual(
      Array(5).fill(readData('scales.json').style_score.default),
    );
  });
});
