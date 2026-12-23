'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Plus, SlidersHorizontal } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useFormatter, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { AppearancePreview } from '@/components/appearance-preview';
import { Choice, FOCUS_RING, Segments } from '@/components/settings/choices';
import { SettingsLink } from '@/components/settings/settings-link';
import { Button } from '@/components/ui/button';
import { useAppearance } from '@/lib/hooks/use-appearance';
import {
  MODES,
  SUPPORTED_THEMES,
  THEME_DESIGN_CHOICES,
  designAsDrawn,
  isAsDrawn,
  resolveLayout,
  type Design,
} from '@/lib/themes';
import { cn } from '@/lib/utils';

/** Where the colour picker starts while there is no accent of the user's own. */
const FIRST_ACCENT = '#b0306a';
/** Width of a picture before it has been measured. */
const TILE_WIDTH = 111;
const TILE_HEIGHT = 102;
const UNDO_MS = 15000;

/** The width of the first child, which all children of a grid share. */
function useTileWidth() {
  const grid = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(TILE_WIDTH);
  useEffect(() => {
    const tile = grid.current?.firstElementChild;
    if (!tile || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width || TILE_WIDTH));
    observer.observe(tile);
    return () => observer.disconnect();
  }, []);
  return { grid, width };
}

const SWATCH = 'relative flex h-12 w-12 items-center justify-center rounded-full';
const DOT = 'flex h-10 w-10 items-center justify-center rounded-full';
const PICKED = 'ring-[3px] ring-primary ring-offset-[3px] ring-offset-background';

/** What most people want to change: the design, its colour, and light or dark. The rest is a page further. */
export function AppearanceSettings() {
  const t = useTranslations('settings.appearance');
  const format = useFormatter();
  const { change, ...appearance } = useAppearance();
  const { design, color, font, corners, accent, layout } = appearance;
  const { theme: mode, setTheme: setMode } = useTheme();
  const { grid, width } = useTileWidth();
  const text = { look: t('sample.look'), day: t('sample.day') };
  const hasMotion = resolveLayout(appearance).home === 'mosaic';

  const pickDesign = (id: Design) => {
    if (id === design) return;
    change(designAsDrawn(id, layout));
    if (isAsDrawn(appearance)) return;
    const before = {
      theme_design: design,
      color_theme: color,
      accent_color: accent,
      theme_font: font,
      theme_corners: corners,
      theme_layout: Object.keys(layout).length > 0 ? layout : null,
    };
    toast(t('replaced'), {
      duration: UNDO_MS,
      // The button of a toast is too small for a finger.
      actionButtonStyle: { height: 44, paddingInline: 14 },
      action: { label: t('undo'), onClick: () => change(before) },
    });
  };

  return (
    <div className="space-y-4">
      <div
        ref={grid}
        role="group"
        aria-label={t('design')}
        className="grid grid-cols-3 gap-x-3 gap-y-2.5 sm:grid-cols-6"
      >
        {THEME_DESIGN_CHOICES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={design === id}
            onClick={() => pickDesign(id)}
            className={cn('min-w-0 rounded-xl text-center', FOCUS_RING)}
          >
            <span className={cn('relative block rounded-xl', design === id && PICKED)}>
              <span className="block overflow-hidden rounded-xl border">
                <AppearancePreview design={id} text={text} width={width} height={TILE_HEIGHT} />
              </span>
              {design === id && (
                <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background">
                  <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                </span>
              )}
            </span>
            <span className={cn('block break-words pt-1.5 text-sm', design === id && 'font-semibold')}>
              {t(`designs.${id}`)}
            </span>
          </button>
        ))}
      </div>

      <Choice title={t('color')} value={accent ? t('customColor') : t(`colors.${color}`)}>
        <div className="grid grid-cols-5 justify-items-center gap-y-1.5 sm:flex sm:flex-wrap sm:gap-3">
          {SUPPORTED_THEMES.map((id) => {
            const isPicked = !accent && color === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isPicked}
                aria-label={t(`colors.${id}`)}
                title={t(`colors.${id}`)}
                onClick={() => change({ color_theme: id, ...(accent && { accent_color: null }) })}
                className={cn(SWATCH, FOCUS_RING)}
              >
                <span className={cn('rounded-full', isPicked && PICKED)}>
                  <span
                    data-color-theme={id}
                    className={cn(DOT, 'border')}
                    style={{ background: 'linear-gradient(135deg, hsl(var(--background)) 50%, hsl(var(--primary)) 50%)' }}
                  />
                </span>
              </button>
            );
          })}
          <label className={cn(SWATCH, 'cursor-pointer focus-within:ring-2 focus-within:ring-ring')} title={t('accentCustom')}>
            <span className={cn(DOT, accent ? cn('bg-primary text-primary-foreground', PICKED) : 'border border-dashed border-foreground/60')}>
              <Plus className="h-5 w-5" aria-hidden="true" />
            </span>
            <input
              type="color"
              aria-label={t('accentCustom')}
              value={accent ?? FIRST_ACCENT}
              onChange={(event) => change({ accent_color: event.target.value.toLowerCase() })}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
        </div>
      </Choice>

      <Segments
        label={t('mode')}
        options={MODES.map((id) => ({ id, name: t(`modes.${id}`) }))}
        value={MODES.find((id) => id === mode)}
        onPick={setMode}
      />

      <SettingsLink
        href="/dashboard/settings/appearance/details"
        icon={SlidersHorizontal}
        title={t('details.title')}
        hint={format.list([t('font'), t('corners'), ...(hasMotion ? [t('motion')] : []), t('areas.title')], { type: 'unit' })}
      />

      {!isAsDrawn(appearance) && (
        <Button variant="ghost" className="h-auto min-h-11 w-full whitespace-normal" onClick={() => change(designAsDrawn(design, layout))}>
          {t('reset', { design: t(`designs.${design}`) })}
        </Button>
      )}
    </div>
  );
}
