'use client';

import { Check } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useAppearance } from '@/lib/hooks/use-appearance';
import {
  ACCENT_PRESETS,
  LAYOUT_OF_THEME,
  LAYOUT_PARTS,
  MODES,
  SUPPORTED_THEMES,
  THEME_LAYOUTS,
  type ColorTheme,
  type Layout,
} from '@/lib/themes';
import { cn } from '@/lib/utils';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const SAMPLE_TEXT = 'Aa';

/** A thumbnail of the home page a theme comes with. */
const HOME_SKETCHES: Record<Layout['home'], React.ReactNode> = {
  cards: (
    <>
      <span className="block h-1.5 w-3/4 rounded-full bg-muted-foreground/40" />
      <span className="mt-2 block h-4 w-12 rounded-sm bg-primary" />
    </>
  ),
  magazine: <span className="block h-full bg-primary" />,
  boutique: (
    <>
      <span className="block h-0.5 bg-muted-foreground" />
      <span className="flex justify-around">
        <span className="h-6 w-4 rounded-b-sm bg-primary" />
        <span className="h-5 w-4 rounded-b-sm bg-muted-foreground/40" />
        <span className="h-6 w-4 rounded-b-sm bg-foreground/70" />
      </span>
    </>
  ),
  stack: (
    <span className="relative mx-auto block h-full w-6">
      <span className="absolute inset-0 rotate-12 rounded-[4px] bg-card shadow" />
      <span className="absolute inset-0 rounded-[4px] bg-primary shadow" />
    </span>
  ),
  plan: (
    <span className="flex h-full flex-col justify-between">
      {[0, 1, 2].map((row) => (
        <span key={row} className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-sm bg-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-muted-foreground/40" />
        </span>
      ))}
    </span>
  ),
};

function ThemePreview({ theme }: { theme: ColorTheme }) {
  return (
    <span
      data-color-theme={theme}
      className="block border-b bg-background p-3 text-foreground"
      aria-hidden="true"
    >
      <span className="block font-heading text-xl font-bold leading-none text-heading">{SAMPLE_TEXT}</span>
      <span className="mt-2 block h-8">{HOME_SKETCHES[LAYOUT_OF_THEME[theme].home]}</span>
    </span>
  );
}

function Swatch({
  label,
  selected,
  onClick,
  className,
  color,
  theme,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
  className?: string;
  color?: string;
  theme?: ColorTheme;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      className={cn('flex h-11 w-11 items-center justify-center rounded-full', FOCUS_RING)}
    >
      <span
        data-color-theme={theme}
        className={cn('h-8 w-8 rounded-full', selected && 'ring-2 ring-ring ring-offset-2 ring-offset-card', className)}
        style={{ backgroundColor: color }}
      />
    </button>
  );
}

export function AppearanceSettings() {
  const t = useTranslations('settings.appearance');
  const { theme, accent, layout, change } = useAppearance();
  const hasOwnLayout = Object.keys(layout).length > 0;
  const { theme: mode, setTheme: setMode } = useTheme();
  const isCustom = accent !== null && !ACCENT_PRESETS.some((preset) => preset.hex === accent);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2" role="group" aria-labelledby="appearance-theme">
          <Label id="appearance-theme">{t('theme')}</Label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SUPPORTED_THEMES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={theme === id}
                onClick={() => change({ color_theme: id, ...(hasOwnLayout && { theme_layout: null }) })}
                className={cn(
                  'overflow-hidden rounded-lg border text-left',
                  FOCUS_RING,
                  theme === id && 'border-primary ring-1 ring-primary'
                )}
              >
                <ThemePreview theme={id} />
                <span className="flex min-h-10 items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
                  {t(`themes.${id}`)}
                  {theme === id && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2" role="group" aria-labelledby="appearance-layout">
          <Label id="appearance-layout">{t('layout.title')}</Label>
          <div className="grid gap-3 sm:grid-cols-3">
            {LAYOUT_PARTS.map((part) => (
              <label key={part} className="space-y-1 text-sm">
                <span className="text-muted-foreground">{t(`layout.parts.${part}`)}</span>
                <select
                  value={layout[part] ?? ''}
                  onChange={(event) => {
                    const picked = { ...layout, [part]: event.target.value || undefined };
                    change({ theme_layout: Object.values(picked).some(Boolean) ? picked : null });
                  }}
                  className={cn('h-11 w-full rounded-md border border-input bg-background px-3', FOCUS_RING)}
                >
                  <option value="">
                    {t('layout.asTheme', { view: t(`layout.views.${part}.${LAYOUT_OF_THEME[theme][part]}`) })}
                  </option>
                  {THEME_LAYOUTS[part].map((view) => (
                    <option key={view} value={view}>
                      {t(`layout.views.${part}.${view}`)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t('layout.hint')}</p>
        </div>

        <div className="space-y-2" role="group" aria-labelledby="appearance-mode">
          <Label id="appearance-mode">{t('mode')}</Label>
          <div className="grid grid-cols-3 rounded-lg bg-muted p-1">
            {MODES.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
                className={cn(
                  'min-h-10 rounded-md px-1 text-sm',
                  FOCUS_RING,
                  mode === id && 'bg-background font-medium shadow-sm'
                )}
              >
                {t(`modes.${id}`)}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t('modeHint')}</p>
        </div>

        <div className="space-y-2" role="group" aria-labelledby="appearance-accent">
          <Label id="appearance-accent">{t('accent')}</Label>
          <div className="flex flex-wrap gap-1">
            <Swatch
              label={t('accentDefault')}
              selected={accent === null}
              onClick={() => change({ accent_color: null })}
              theme={theme}
              className="bg-primary"
            />
            {ACCENT_PRESETS.map(({ name, hex }) => (
              <Swatch
                key={name}
                label={t(`accents.${name}`)}
                selected={accent === hex}
                onClick={() => change({ accent_color: hex })}
                color={hex}
              />
            ))}
            <label
              title={t('accentCustom')}
              className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2"
            >
              <span
                className={cn('h-8 w-8 rounded-full', isCustom && 'ring-2 ring-ring ring-offset-2 ring-offset-card')}
                style={{
                  background: 'conic-gradient(#e55, #ec5, #5b6, #4bd, #75d, #e5a, #e55)',
                }}
              />
              <input
                type="color"
                aria-label={t('accentCustom')}
                value={accent ?? ACCENT_PRESETS[0].hex}
                onChange={(event) => change({ accent_color: event.target.value.toLowerCase() })}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">{t('accentHint')}</p>
        </div>
      </CardContent>
    </Card>
  );
}
