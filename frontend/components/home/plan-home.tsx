'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  ChosenBadge,
  HOME_TITLE,
  ItemImage,
  LookBoard,
  LookDate,
  NoLooks,
  WeatherLine,
  lookReason,
  useLookName,
  useTempUnit,
  useWearLabel,
} from '@/components/home/look-parts';
import { ItemPicker } from '@/components/shared/item-picker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDescribeError } from '@/lib/errors';
import { inGroupOrder } from '@/lib/garment-groups';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import type { Outfit, OutfitItem } from '@/lib/hooks/use-outfits';
import { usePatchOutfit } from '@/lib/hooks/use-studio';
import { useTypeLabel } from '@/lib/hooks/use-translated-constants';
import { useWeather } from '@/lib/hooks/use-weather';
import { displayValue } from '@/lib/temperature';
import type { Item } from '@/lib/types';
import { cn } from '@/lib/utils';

function WeatherFigures() {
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

function SwapDialog({ look, item, onClose }: { look: Outfit; item: OutfitItem; onClose: () => void }) {
  const t = useTranslations('dashboard.looks');
  const typeLabel = useTypeLabel();
  const describeError = useDescribeError();
  const patch = usePatchOutfit();
  const { type } = item;
  const worn = new Set(look.items.map(({ id }) => id));

  const swap = async (replacement: Item) => {
    if (patch.isPending || worn.has(replacement.id)) return;
    const items = look.items.map(({ id }) => (id === item.id ? replacement.id : id));
    try {
      await patch.mutateAsync({ id: look.id, payload: { items } });
      onClose();
    } catch (error) {
      toast.error(describeError(error, t('swapFailed')));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('swapTitle', { name: item.name || typeLabel(item.type) })}</DialogTitle>
          <DialogDescription>{t('swapHint')}</DialogDescription>
        </DialogHeader>
        <ItemPicker selectedIds={worn} onToggle={swap} filterType={type} />
      </DialogContent>
    </Dialog>
  );
}

export function PlanHome({ looks }: { looks: HomeLooks }) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const typeLabel = useTypeLabel();
  const wearLabel = useWearLabel();
  const [swapping, setSwapping] = useState<OutfitItem | null>(null);
  const { current, others, today } = looks;
  if (!current) {
    return (
      <div className="space-y-3">
        <WeatherFigures />
        <NoLooks looks={looks} />
      </div>
    );
  }
  const label = wearLabel(current, today);

  return (
    <div className="space-y-3">
      <div>
        <h1 className={cn(HOME_TITLE, 'text-2xl')}>{nameOf(current)}</h1>
        <WeatherLine today={today} />
        <LookDate look={current} today={today} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <div className="space-y-3">
          <WeatherFigures />
          <ul className="divide-y rounded-lg border bg-card px-3">
            {inGroupOrder(current.items).map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-white">
                  <ItemImage item={item} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.name || typeLabel(item.type)}</span>
                  <span className="block text-xs text-muted-foreground">{typeLabel(item.type)}</span>
                </span>
                <Button
                  variant="ghost"
                  className="h-11 px-2 text-primary"
                  onClick={() => setSwapping(item)}
                  aria-label={t('swapTitle', { name: item.name || typeLabel(item.type) })}
                >
                  {t('swap')}
                </Button>
              </li>
            ))}
          </ul>
          {label ? (
            <Button size="lg" className="w-full" disabled={looks.isBusy} onClick={() => looks.wear(current)}>
              {label}
            </Button>
          ) : (
            <ChosenBadge className="w-full justify-center" />
          )}
          {lookReason(current) && <p className="text-sm text-muted-foreground">{lookReason(current)}</p>}
        </div>
        {others.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            {others.slice(0, 4).map((look) => (
              <button
                key={look.id}
                type="button"
                onClick={() => looks.show(look)}
                className="flex flex-col rounded-lg border bg-card p-2.5 text-left"
              >
                <span className="w-full truncate text-sm font-semibold">{nameOf(look)}</span>
                <LookDate look={look} today={today} />
                <LookBoard look={look} className="mt-auto h-36 w-full overflow-hidden rounded-md" />
              </button>
            ))}
          </div>
        )}
      </div>
      {swapping && <SwapDialog look={current} item={swapping} onClose={() => setSwapping(null)} />}
    </div>
  );
}
