'use client';

import Link from 'next/link';
import { Check, Sparkles } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { GarmentImage } from '@/components/closet/garment-image';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { inGroupOrder } from '@/lib/garment-groups';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import { useOutfitTitle } from '@/lib/hooks/use-outfit-title';
import type { Outfit, OutfitItem } from '@/lib/hooks/use-outfits';
import { usePreferences } from '@/lib/hooks/use-preferences';
import { useOccasionLabel, useTypeLabel, useWeatherConditionLabel } from '@/lib/hooks/use-translated-constants';
import { useWeather } from '@/lib/hooks/use-weather';
import { displayValue, type TempUnit } from '@/lib/temperature';
import { cn, formatDate, formatRelativeDate } from '@/lib/utils';

export const HOME_TITLE = 'text-balance font-heading font-bold leading-[1.05] tracking-tight text-heading';

/** What a look is called, as on the outfits page. */
export const useLookName = useOutfitTitle;

export const lookReason = (look: Outfit) => look.reasoning || look.highlights?.[0] || look.style_notes;

/** What to say below the name of a look, which is its reason already when it has no name of its own. */
export function reasonBelowName({ name, reasoning, highlights, style_notes }: Outfit) {
  const isInName = !name && (reasoning || highlights?.[0]);
  return [reasoning, highlights?.[0], style_notes].filter(Boolean)[isInName ? 1 : 0];
}

/** A piece of a look or of the wardrobe. */
export type PhotoItem = Pick<OutfitItem, 'id' | 'type'> &
  Partial<Pick<OutfitItem, 'name' | 'thumbnail_url' | 'image_url'>>;

export function ItemImage({ item, className, large }: { item: PhotoItem; className?: string; large?: boolean }) {
  const typeLabel = useTypeLabel();
  const url = (large && item.image_url) || item.thumbnail_url || item.image_url;
  const name = item.name || typeLabel(item.type);
  if (!url) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-muted p-2 text-center text-xs text-muted-foreground">
        {name}
      </span>
    );
  }
  return <GarmentImage src={url} alt={name} sizes="50vw" draggable={false} className={className} />;
}

/** Every piece of a look on one board, the outermost first. */
export function LookBoard({ look, className, large }: { look: Outfit; className?: string; large?: boolean }) {
  const items = inGroupOrder(look.items);
  return (
    <div
      className={cn(
        'grid auto-rows-[minmax(0,1fr)] gap-1',
        items.length > 1 && 'grid-cols-2',
        className
      )}
    >
      {items.map((item, index) => (
        <div
          key={item.id}
          className={cn(
            'relative min-h-0 overflow-hidden rounded-md bg-white',
            index === 0 && items.length > 1 && items.length % 2 === 1 && 'row-span-2'
          )}
        >
          <ItemImage item={item} large={large} />
        </div>
      ))}
    </div>
  );
}

export function useTempUnit(): TempUnit {
  const { data: preferences } = usePreferences();
  return preferences?.temperature_unit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
}

/** "Tuesday, 6°, light rain" */
export function WeatherLine({ today, className }: { today: string; className?: string }) {
  const t = useTranslations('dashboard');
  const locale = useLocale();
  const unit = useTempUnit();
  const conditionLabel = useWeatherConditionLabel();
  const { data: weather, isError } = useWeather();
  const weekday = formatDate(today, locale, { weekday: 'long' });

  return (
    <p className={cn('text-sm text-muted-foreground', className)}>
      {[weekday, weather && `${displayValue(weather.temperature, unit)}°`, weather && conditionLabel(weather.condition)]
        .filter(Boolean)
        .join(', ')}
      {isError && (
        <>
          {' · '}
          <Link href="/dashboard/settings" className="underline underline-offset-4">
            {t('weather.setLocation')}
          </Link>
        </>
      )}
    </p>
  );
}

export function WeatherFigures() {
  const t = useTranslations('dashboard.looks');
  const locale = useLocale();
  const unit = useTempUnit();
  const { data: weather } = useWeather();
  if (!weather) return null;

  const degrees = (celsius: number | null | undefined) =>
    celsius === null || celsius === undefined ? null : `${displayValue(celsius, unit)}°`;
  const figures = [
    [t('weatherNow'), degrees(weather.temperature)],
    [t('weatherLow'), degrees(weather.temp_min)],
    [t('weatherHigh'), degrees(weather.temp_max)],
    [t('weatherRain'), (weather.precipitation_chance / 100).toLocaleString(locale, { style: 'percent' })],
  ].filter(([, value]) => value !== null);

  return (
    <dl className="flex justify-around rounded-lg border bg-card px-2 py-3 text-center">
      {figures.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Says when a look is meant for, unless that is today. */
export function LookDate({ look, today }: { look: Outfit; today: string }) {
  const locale = useLocale();
  if (!look.scheduled_for || look.scheduled_for === today) return null;
  return (
    <span className="text-sm capitalize text-muted-foreground">
      {formatRelativeDate(look.scheduled_for, locale, today)}
    </span>
  );
}

/** The label of the main button, or null for the look already chosen. */
export function useWearLabel() {
  const t = useTranslations('dashboard.looks');
  return (look: Outfit, today: string) => {
    if (look.status !== 'pending') return null;
    return !look.scheduled_for || look.scheduled_for === today ? t('wearToday') : t('wear');
  };
}

export function ChosenBadge({ className }: { className?: string }) {
  const t = useTranslations('dashboard.looks');
  return (
    <span className={cn('inline-flex min-h-11 items-center gap-2 font-semibold text-primary', className)}>
      <Check className="h-5 w-5" aria-hidden="true" />
      {t('chosen')}
    </span>
  );
}

export function LooksSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-[380px] w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}

/** Stands in for the look while there is none: still failing to load, or all answered. */
export function NoLooks({ looks, className }: { looks: HomeLooks; className?: string }) {
  const t = useTranslations('dashboard');
  const tc = useTranslations('common');
  const tNav = useTranslations('nav');
  const aiUiEnabled = useAiUiEnabled();

  return (
    <div className={cn('flex flex-col items-center gap-4 px-4 py-14 text-center', className)}>
      <h1 className={cn(HOME_TITLE, 'text-3xl')}>{looks.isError ? t('looks.loadFailed') : t('looks.noneTitle')}</h1>
      {!looks.isError && <p className="max-w-sm text-muted-foreground">{t('pendingOutfits.noPending')}</p>}
      {looks.isError ? (
        <Button onClick={looks.retry}>{tc('retry')}</Button>
      ) : aiUiEnabled ? (
        <Button asChild>
          <Link href="/dashboard/suggest">
            <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
            {t('weather.getOutfitSuggestion')}
          </Link>
        </Button>
      ) : (
        <Button asChild>
          <Link href="/dashboard/outfits">{tNav('outfits')}</Link>
        </Button>
      )}
    </div>
  );
}
