'use client';

import { useTranslations } from 'next-intl';
import { Choice, FOCUS_RING, Segments } from '@/components/settings/choices';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAppearance } from '@/lib/hooks/use-appearance';
import {
  LAYOUT_OF_DESIGN,
  THEME_CORNERS_CHOICES,
  THEME_DESIGN_CHOICES,
  THEME_FONT_CHOICES,
  THEME_LAYOUTS,
  resolveLayout,
  type AreaPart,
  type Layout,
  type LayoutPart,
} from '@/lib/themes';
import { cn } from '@/lib/utils';

const SAMPLE_TEXT = 'Look';

function PictureOption({
  name,
  selected,
  onClick,
  className,
  children,
}: {
  name: string;
  selected: boolean;
  onClick: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={name}
      title={name}
      onClick={onClick}
      className={cn(
        'flex h-14 min-w-0 items-center justify-center overflow-hidden rounded-md border bg-card',
        FOCUS_RING,
        selected && 'border-primary ring-2 ring-primary',
        className
      )}
    >
      {children}
    </button>
  );
}

/** The single parts of the appearance, for those who want to change one of them. */
export function AppearanceDetails() {
  const t = useTranslations('settings.appearance');
  const { design, font, corners, layout: ownLayout, change } = useAppearance();
  const layout = resolveLayout({ design, layout: ownLayout });

  const pickView = <Part extends LayoutPart>(part: Part, view: Layout[Part]) => {
    const picked: Partial<Layout> = { ...ownLayout, [part]: view };
    if (view === LAYOUT_OF_DESIGN[design][part]) delete picked[part];
    change({ theme_layout: Object.keys(picked).length > 0 ? picked : null });
  };

  const area = <Part extends AreaPart>(part: Part, views: { id: Layout[Part]; name: string }[]) => {
    const name = t(`areas.parts.${part as AreaPart}`);
    return (
      <div className="flex min-h-14 items-center justify-between gap-3">
        <span>{name}</span>
        <Select value={layout[part]} onValueChange={(view) => pickView(part, view as Layout[Part])}>
          <SelectTrigger
            aria-label={name}
            className="h-auto min-h-11 w-auto min-w-0 gap-2 border-0 bg-transparent px-2 text-right text-base [&>span]:line-clamp-none"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {views.map(({ id, name }) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  };
  /** Every design has a view of its own for these pages, so they go by its name. */
  const viewsOfDesigns = <Part extends 'home' | 'closet'>(part: Part) =>
    THEME_DESIGN_CHOICES.map((id) => ({ id: LAYOUT_OF_DESIGN[id][part], name: t(`designs.${id}`) }));

  return (
    <div className="space-y-6">
      <Choice title={t('font')} value={t(`fonts.${font}`)}>
        <div className="grid grid-cols-3 gap-2">
          {THEME_FONT_CHOICES.map((id) => (
            <PictureOption
              key={id}
              name={t(`fonts.${id}`)}
              selected={font === id}
              onClick={() => change({ theme_font: id })}
            >
              <span data-font={id} className="font-heading text-2xl font-bold" aria-hidden="true">
                {SAMPLE_TEXT}
              </span>
            </PictureOption>
          ))}
        </div>
      </Choice>

      <Choice title={t('corners')}>
        <div className="grid grid-cols-4 gap-2">
          {THEME_CORNERS_CHOICES.map((id) => (
            <PictureOption
              key={id}
              name={t(`cornerNames.${id}`)}
              selected={corners === id}
              onClick={() => change({ theme_corners: id })}
              className="h-auto min-h-20 flex-col justify-start gap-2 px-1 pb-2 pt-3"
            >
              {/* Drawn larger than life, or two of them would look the same. */}
              <span
                data-corners={id}
                className="h-8 w-10 shrink-0 border-l-[3px] border-t-[3px] border-foreground"
                style={{ borderTopLeftRadius: 'calc(var(--radius) * 1.6)' }}
                aria-hidden="true"
              />
              <span className="text-xs leading-tight">{t(`cornerNames.${id}`)}</span>
            </PictureOption>
          ))}
        </div>
      </Choice>

      {layout.home === 'mosaic' && (
        <Choice title={t('motion')}>
          <Segments
            label={t('motion')}
            options={THEME_LAYOUTS.motion.map((id) => ({ id, name: t(`motions.${id}`) }))}
            value={layout.motion}
            onPick={(id) => pickView('motion', id)}
          />
        </Choice>
      )}

      <Choice title={t('areas.title')}>
        <div className="divide-y rounded-lg border bg-card px-4 text-card-foreground">
          {area('home', viewsOfDesigns('home'))}
          {area('closet', viewsOfDesigns('closet'))}
          {area('outfits', THEME_LAYOUTS.outfits.map((id) => ({ id, name: t(`areas.outfits.${id}`) })))}
          {area('navigation', THEME_LAYOUTS.navigation.map((id) => ({ id, name: t(`areas.navigation.${id}`) })))}
        </div>
      </Choice>
    </div>
  );
}
