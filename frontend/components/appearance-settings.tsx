'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import { AppearancePreview } from '@/components/appearance-preview';
import { Button } from '@/components/ui/button';
import { useAppearance } from '@/lib/hooks/use-appearance';
import {
  LAYOUT_OF_DESIGN,
  MODES,
  STYLE_OF_DESIGN,
  SUPPORTED_THEMES,
  THEME_CORNERS_CHOICES,
  THEME_DESIGN_CHOICES,
  THEME_FONT_CHOICES,
  THEME_LAYOUTS,
  resolveLayout,
  type Design,
  type Layout,
  type LayoutPart,
} from '@/lib/themes';
import { cn } from '@/lib/utils';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

const SAMPLE_TEXT = 'Aa';
/** Where the colour picker starts while there is no accent of the user's own. */
const FIRST_ACCENT = '#b0306a';

/** A row of tiles that scrolls sideways and starts at the one in use. */
function TileRow({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = row.current;
    const selected = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (list && selected) list.scrollLeft = selected.offsetLeft - (list.clientWidth - selected.offsetWidth) / 2;
  }, []);

  return (
    <div
      ref={row}
      role="group"
      aria-label={label}
      className={cn(
        'relative flex gap-3 overflow-x-auto py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      {children}
    </div>
  );
}

function PreviewTile({
  name,
  label = name,
  selected,
  onClick,
  children,
}: {
  name: string;
  label?: string;
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={(event) => {
        onClick();
        event.currentTarget.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }}
      className={cn('shrink-0 rounded-xl text-center', FOCUS_RING)}
    >
      <span
        className={cn('block overflow-hidden rounded-xl border', selected && 'border-primary ring-2 ring-primary')}
      >
        {children}
      </span>
      <span className={cn('block pt-2 text-sm font-medium', selected && 'font-bold text-primary')}>{name}</span>
    </button>
  );
}

function OptionTile({
  name,
  selected,
  onClick,
  children,
}: {
  name: string;
  selected: boolean;
  onClick: () => void;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex min-h-12 min-w-0 flex-col items-center justify-center gap-1.5 rounded-md border bg-background px-1 py-2 text-xs',
        FOCUS_RING,
        selected && 'border-primary font-semibold ring-1 ring-primary'
      )}
    >
      {children}
      <span className="max-w-full break-words">{name}</span>
    </button>
  );
}

function Section({
  title,
  value,
  open,
  onToggle,
  children,
}: {
  title: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className={cn('flex min-h-14 w-full items-center gap-3 rounded-md text-left', FOCUS_RING)}
      >
        <span className="flex-1">{title}</span>
        <span className="text-right text-sm text-muted-foreground">{value}</span>
        <ChevronDown className={cn('h-5 w-5 shrink-0', open && 'rotate-180')} aria-hidden="true" />
      </button>
      <div id={id} hidden={!open} className="pb-4">
        {open && children}
      </div>
    </div>
  );
}

const PANEL = 'divide-y rounded-lg border bg-card px-4 text-card-foreground';
const HEADING = 'text-xl font-semibold';

export function AppearanceSettings() {
  const t = useTranslations('settings.appearance');
  const { design, color, font, corners, accent, layout: ownLayout, change } = useAppearance();
  const { theme: mode, setTheme: setMode } = useTheme();
  const [open, setOpen] = useState<string | null>('color');
  const toggle = (section: string) => ({
    open: open === section,
    onToggle: () => setOpen(open === section ? null : section),
  });

  const layout = resolveLayout({ design, layout: ownLayout });
  const { motion: ownMotion, ...ownAreas } = ownLayout;
  const hasOwnLayout = Object.keys(ownAreas).length > 0;
  const designName = t(`designs.${design}`);
  const intended = STYLE_OF_DESIGN[design];
  const isIntended =
    accent === null && color === intended.color && font === intended.font && corners === intended.corners;
  const text = { look: t('sample.look'), day: t('sample.day'), closet: t('areas.parts.closet') };

  const pickView = <Part extends LayoutPart>(part: Part, view: Layout[Part]) => {
    const picked: Partial<Layout> = { ...ownLayout, [part]: view };
    if (view === LAYOUT_OF_DESIGN[design][part]) delete picked[part];
    change({ theme_layout: Object.keys(picked).length > 0 ? picked : null });
  };

  const areaTiles = (part: 'home' | 'closet', page: (id: Design) => React.ComponentProps<typeof AppearancePreview>['page']) => (
    <div>
      <h3 className="font-sans text-sm font-semibold">{t(`areas.parts.${part}`)}</h3>
      <TileRow label={t(`areas.parts.${part}`)} className="-mx-4 px-4">
        {THEME_DESIGN_CHOICES.map((id) => (
          <PreviewTile
            key={id}
            name={t(`designs.${id}`)}
            label={`${t(`areas.parts.${part}`)}: ${t(`designs.${id}`)}`}
            selected={layout[part] === LAYOUT_OF_DESIGN[id][part]}
            onClick={() => pickView(part, LAYOUT_OF_DESIGN[id][part])}
          >
            <AppearancePreview page={page(id)} text={text} width={96} height={156} />
          </PreviewTile>
        ))}
      </TileRow>
    </div>
  );

  const viewOptions = (part: 'navigation' | 'outfits') => (
    <div className="space-y-2">
      <h3 className="font-sans text-sm font-semibold">{t(`areas.parts.${part}`)}</h3>
      <div className="grid grid-cols-2 gap-2">
        {THEME_LAYOUTS[part].map((view) => (
          <OptionTile
            key={view}
            name={t(`areas.${part}.${view}`)}
            selected={layout[part] === view}
            onClick={() => pickView(part, view)}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h2 className={HEADING}>{t('design')}</h2>
        <TileRow label={t('design')} className="-mx-4 px-4 sm:mx-0 sm:px-1">
          {THEME_DESIGN_CHOICES.map((id) => (
            <PreviewTile
              key={id}
              name={t(`designs.${id}`)}
              selected={design === id}
              onClick={() => change({ theme_design: id, ...(Object.keys(ownLayout).length > 0 && { theme_layout: null }) })}
            >
              <AppearancePreview
                page={{ home: LAYOUT_OF_DESIGN[id].home }}
                navigation={LAYOUT_OF_DESIGN[id].navigation}
                text={text}
                width={136}
                height={278}
              />
            </PreviewTile>
          ))}
        </TileRow>
        <p className="text-sm text-muted-foreground">{t(`designHints.${design}`)}</p>
      </section>

      <section className="space-y-3">
        <h2 className={HEADING}>{t('style')}</h2>
        <div className={PANEL}>
          <Section
            title={t('color')}
            value={accent ? t('colorWithAccent', { color: t(`colors.${color}`) }) : t(`colors.${color}`)}
            {...toggle('color')}
          >
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {SUPPORTED_THEMES.map((id) => (
                <OptionTile
                  key={id}
                  name={t(`colors.${id}`)}
                  selected={color === id}
                  onClick={() => change({ color_theme: id, ...(accent && { accent_color: null }) })}
                >
                  <span
                    data-color-theme={id}
                    className="h-9 w-9 rounded-full border"
                    style={{ background: 'linear-gradient(135deg, hsl(var(--background)) 50%, hsl(var(--primary)) 50%)' }}
                    aria-hidden="true"
                  />
                </OptionTile>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="relative flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-background px-3 text-sm focus-within:ring-2 focus-within:ring-ring">
                <span className="h-5 w-5 rounded-full bg-primary" aria-hidden="true" />
                {t('accentCustom')}
                <input
                  type="color"
                  aria-label={t('accentCustom')}
                  value={accent ?? FIRST_ACCENT}
                  onChange={(event) => change({ accent_color: event.target.value.toLowerCase() })}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
              {accent && (
                <Button variant="ghost" className="min-h-11" onClick={() => change({ accent_color: null })}>
                  {t('accentRemove')}
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{t('accentHint')}</p>
          </Section>

          <Section title={t('font')} value={t(`fonts.${font}`)} {...toggle('font')}>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {THEME_FONT_CHOICES.map((id) => (
                <OptionTile
                  key={id}
                  name={t(`fonts.${id}`)}
                  selected={font === id}
                  onClick={() => change({ theme_font: id })}
                >
                  <span data-font={id} className="font-heading text-2xl font-bold leading-tight" aria-hidden="true">
                    {SAMPLE_TEXT}
                  </span>
                </OptionTile>
              ))}
            </div>
          </Section>

          <Section title={t('corners')} value={t(`cornerNames.${corners}`)} {...toggle('corners')}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEME_CORNERS_CHOICES.map((id) => (
                <OptionTile
                  key={id}
                  name={t(`cornerNames.${id}`)}
                  selected={corners === id}
                  onClick={() => change({ theme_corners: id })}
                >
                  <span
                    data-corners={id}
                    className="h-8 w-11 border-l-[3px] border-t-[3px] border-foreground"
                    style={{ borderTopLeftRadius: 'var(--radius)' }}
                    aria-hidden="true"
                  />
                </OptionTile>
              ))}
            </div>
          </Section>

          {layout.home === 'mosaic' && (
            <Section title={t('motion')} value={t(`motions.${layout.motion}`)} {...toggle('motion')}>
              <div className="grid grid-cols-3 gap-2">
                {THEME_LAYOUTS.motion.map((id) => (
                  <OptionTile
                    key={id}
                    name={t(`motions.${id}`)}
                    selected={layout.motion === id}
                    onClick={() => pickView('motion', id)}
                  />
                ))}
              </div>
            </Section>
          )}
        </div>
        {isIntended ? (
          <p className="text-sm text-muted-foreground">{t('styleIsIntended', { design: designName })}</p>
        ) : (
          <Button
            variant="outline"
            className="h-auto min-h-11 w-full whitespace-normal"
            onClick={() =>
              change({
                color_theme: intended.color,
                accent_color: null,
                theme_font: intended.font,
                theme_corners: intended.corners,
              })
            }
          >
            {t('styleReset', { design: designName })}
          </Button>
        )}
      </section>

      <section className="space-y-3">
        <h2 className={HEADING}>{t('areas.title')}</h2>
        <div className={PANEL}>
          <Section
            title={t('areas.label')}
            value={hasOwnLayout ? t('areas.mixed') : t('areas.like', { design: designName })}
            {...toggle('areas')}
          >
            <div className="space-y-5">
              {areaTiles('home', (id) => ({ home: LAYOUT_OF_DESIGN[id].home }))}
              {areaTiles('closet', (id) => ({ closet: LAYOUT_OF_DESIGN[id].closet }))}
              {viewOptions('navigation')}
              {viewOptions('outfits')}
              <div className="space-y-1">
                <h3 className="font-sans text-sm font-semibold">{t('areas.otherPages')}</h3>
                <p className="text-sm text-muted-foreground">{t('areas.otherPagesHint')}</p>
              </div>
              {hasOwnLayout && (
                <Button
                  variant="outline"
                  className="h-auto min-h-11 w-full whitespace-normal"
                  onClick={() => change({ theme_layout: ownMotion ? { motion: ownMotion } : null })}
                >
                  {t('areas.reset', { design: designName })}
                </Button>
              )}
            </div>
          </Section>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className={HEADING} id="appearance-mode">
          {t('mode')}
        </h2>
        <div className="grid grid-cols-3 rounded-lg bg-muted p-1" role="group" aria-labelledby="appearance-mode">
          {MODES.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={cn(
                'min-h-11 rounded-md px-1 text-sm',
                FOCUS_RING,
                mode === id && 'bg-background font-medium shadow-sm'
              )}
            >
              {t(`modes.${id}`)}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t('modeHint')}</p>
      </section>
    </div>
  );
}
