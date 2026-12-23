'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bell, Cloud, CloudRain, Plus, RefreshCw, Shirt, Snowflake, Sparkles, Sun, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import {
  ChosenBadge,
  HOME_TITLE,
  ItemImage,
  LookDate,
  WeatherFigures,
  reasonBelowName,
  useLookName,
  useTempUnit,
  useWearLabel,
  type PhotoItem,
} from '@/components/home/look-parts';
import { MosaicBoard, type RenderTile } from '@/components/home/mosaic-board';
import { TileSheet } from '@/components/home/tile-sheet';
import { Button } from '@/components/ui/button';
import { inGroupOrder } from '@/lib/garment-groups';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import { useItems } from '@/lib/hooks/use-items';
import { useLayout } from '@/lib/hooks/use-layout';
import { useOutfits, type Outfit } from '@/lib/hooks/use-outfits';
import { useTypeLabel, useWeatherConditionLabel } from '@/lib/hooks/use-translated-constants';
import { useWeather } from '@/lib/hooks/use-weather';
import { ItemLink } from '@/lib/item-dialog-context';
import type { MosaicContents, Shape } from '@/lib/mosaic';
import { displayValue } from '@/lib/temperature';
import type { CurrentWeather } from '@/lib/types';
import { cn, formatDate } from '@/lib/utils';

const PIECES = 24;
const SAVED_LOOKS = 12;
/** Fewer favorites than this would come round too often, so other pieces join them. */
const ENOUGH_FAVORITES = 6;

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';
const NAME = 'font-heading italic';

/** Every piece of a look, side by side on a wide tile and in two columns on a tall one. */
function LookPhotos({ look, shape }: { look: Outfit; shape: Shape }) {
  const items = inGroupOrder(look.items);
  const isOdd = items.length % 2 === 1;
  return (
    <span
      className={cn(
        'mosaic-photos grid min-h-0 flex-1 auto-rows-[minmax(0,1fr)] gap-px',
        shape === 'wide' ? 'auto-cols-[minmax(0,1fr)] grid-flow-col' : 'grid-cols-2',
      )}
      aria-hidden="true"
    >
      {items.map((item, index) => (
        <span
          key={item.id}
          className={cn('relative min-h-0 bg-white', shape !== 'wide' && index === 0 && isOdd && 'col-span-2')}
        >
          <ItemImage item={item} large />
        </span>
      ))}
    </span>
  );
}

function LookFace({ look, shape, label, isNew }: { look: Outfit; shape: Shape; label: string; isNew?: boolean }) {
  const t = useTranslations('dashboard.mosaic');
  const name = useLookName()(look);
  if (isNew && shape === 'tall') {
    return (
      <>
        <span className="px-3 pb-1 pt-2.5 font-heading text-[2.9rem] leading-none" aria-hidden="true">
          {t('new')}
        </span>
        <LookPhotos look={look} shape={shape} />
        <Caption name={name} label={label} />
      </>
    );
  }
  return (
    <>
      <LookPhotos look={look} shape={shape} />
      <Caption name={name} label={label} inline={shape === 'wide'} />
    </>
  );
}

function Caption({ name, label, inline }: { name: string; label: string; inline?: boolean }) {
  return (
    <span className={cn('block shrink-0 px-3 pb-3 pt-2 leading-tight', inline && 'flex items-baseline gap-2')}>
      <span className={cn(NAME, 'min-w-0 text-lg leading-[1.1]', inline ? 'line-clamp-2' : 'line-clamp-3 hyphens-auto break-words')}>
        {name}
      </span>
      <span className={cn('text-xs text-muted-foreground', inline ? 'shrink-0' : 'mt-0.5 block')}>{label}</span>
    </span>
  );
}

function PieceFace({ item, shape, label }: { item: PhotoItem; shape: Shape; label: string }) {
  const typeLabel = useTypeLabel();
  const isWide = shape === 'wide';
  return (
    <span className={cn('flex min-h-0 flex-1 items-center', isWide ? 'gap-4 pl-6 pr-4' : 'flex-col')}>
      <span
        className={cn(
          'mosaic-arch relative min-h-0 overflow-hidden bg-white',
          isWide ? 'mt-3 h-[calc(100%-0.75rem)] w-[36%] shrink-0' : 'mt-3 flex-1',
          !isWide && (shape === 'tall' ? 'w-[calc(100%-1.75rem)]' : 'w-[62%]'),
        )}
        aria-hidden="true"
      >
        <ItemImage item={item} large />
      </span>
      <span className={cn('min-w-0 leading-tight', isWide ? 'flex-1' : 'w-full shrink-0 px-3 pb-3 pt-1.5 text-center')}>
        <span className={cn(NAME, 'block leading-[1.15]', isWide ? 'line-clamp-3 text-2xl' : 'line-clamp-2 hyphens-auto break-words text-[clamp(0.95rem,4.4vw,1.05rem)]')}>
          {item.name || typeLabel(item.type)}
        </span>
        <span className={cn('mt-0.5 block text-xs text-muted-foreground', shape === 'small' && 'sr-only')}>{label}</span>
      </span>
    </span>
  );
}

function ShortcutFace({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="flex flex-1 flex-col justify-between p-4">
      <Icon className="h-7 w-7" strokeWidth={1.25} aria-hidden="true" />
      <span className={cn(NAME, 'hyphens-auto break-words text-[clamp(1.2rem,6vw,1.6rem)] leading-[1.08]')}>{label}</span>
    </span>
  );
}

function WeatherFace({ weather, shape }: { weather: CurrentWeather; shape: Shape }) {
  const conditionLabel = useWeatherConditionLabel();
  const unit = useTempUnit();
  const { temp_max: high, temp_min: low } = weather;
  return (
    <span className="flex flex-1 flex-col justify-between p-4">
      <span className="flex items-start justify-between">
        <span className={cn('font-heading leading-none', shape === 'tall' ? 'text-7xl' : 'text-5xl')}>
          {displayValue(weather.temperature, unit)}°
        </span>
        <WeatherIcon weather={weather} />
      </span>
      <span className={cn('leading-snug', shape === 'tall' ? 'text-base' : 'text-sm')}>
        <span className="line-clamp-2 break-words">{conditionLabel(weather.condition)}</span>
        {high != null && low != null && (
          <span className="block whitespace-nowrap">
            {displayValue(high, unit)}° / {displayValue(low, unit)}°
          </span>
        )}
      </span>
    </span>
  );
}

function WeatherIcon({ weather }: { weather: CurrentWeather }) {
  const { condition_code: code } = weather;
  // WMO codes: up to 1 is clear, 71 to 77 and 85 to 86 are snow, everything else from 51 on is wet.
  const isSnow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const Icon = isSnow ? Snowflake : code >= 51 ? CloudRain : code <= 1 ? Sun : Cloud;
  return <Icon className="h-8 w-8 sm:h-10 sm:w-10" strokeWidth={1.5} aria-hidden="true" />;
}

function LookPieces({ look }: { look: Outfit }) {
  const items = inGroupOrder(look.items);
  return (
    <div className="grid grid-cols-2 gap-0.5">
      {items.map((item, index) => (
        <ItemLink
          key={item.id}
          itemId={item.id}
          className={cn(
            'relative block bg-white focus-visible:z-[1]',
            FOCUS,
            index === 0 && items.length % 2 === 1 ? 'col-span-2 aspect-[2/1]' : 'aspect-square',
          )}
        >
          <ItemImage item={item} large />
        </ItemLink>
      ))}
    </div>
  );
}

function LookPage({ look, looks, onDone }: { look: Outfit; looks: HomeLooks; onDone: () => void }) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const label = useWearLabel()(look, looks.today);
  return (
    <>
      <LookPieces look={look} />
      <div className="space-y-4 px-4 pb-8 pt-6">
        <div>
          <h2 className="break-words text-3xl">{nameOf(look)}</h2>
          <LookDate look={look} today={looks.today} />
        </div>
        {reasonBelowName(look) && <p className="max-w-prose leading-relaxed">{reasonBelowName(look)}</p>}
        <div className="flex flex-wrap gap-2.5">
          {label ? (
            <Button
              size="lg"
              className="flex-1"
              disabled={looks.isBusy}
              onClick={() => {
                onDone();
                void looks.wear(look);
              }}
            >
              {label}
            </Button>
          ) : (
            <ChosenBadge className="flex-1" />
          )}
          {looks.others.length > 0 && (
            <Button size="lg" variant="secondary" className="flex-1" onClick={looks.showNext}>
              {t('another')}
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

type Sheet = { kind: 'weather' } | { kind: 'look' } | { kind: 'saved'; id: string };

/** Tiles of several sizes that keep moving and changing. Each one opens into a page of its own. */
export function MosaicHome({ looks }: { looks: HomeLooks }) {
  const t = useTranslations('dashboard.mosaic');
  const tHome = useTranslations('dashboard');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const nameOf = useLookName();
  const conditionLabel = useWeatherConditionLabel();
  const unit = useTempUnit();
  const aiUiEnabled = useAiUiEnabled();
  const { motion } = useLayout();
  const { data: weather, isError: weatherFailed } = useWeather();
  const favorites = useItems({ favorite: true, is_archived: false }, 1, PIECES);
  const recent = useItems({ is_archived: false, sort_by: 'created_at', sort_order: 'desc' }, 1, PIECES);
  const saved = useOutfits({ is_lookbook: true }, 1, SAVED_LOOKS);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [origin, setOrigin] = useState<HTMLElement | null>(null);

  const { current, today } = looks;
  const isChosen = current?.status === 'accepted';

  const pieces = useMemo(() => {
    const loved = favorites.data?.items ?? [];
    const others = (recent.data?.items ?? []).filter(({ id }) => loved.every((item) => item.id !== id));
    return new Map(
      [...loved, ...(loved.length < ENOUGH_FAVORITES ? others : [])].map((item) => [
        `piece ${item.id}`,
        { item, isFavorite: loved.includes(item) },
      ]),
    );
  }, [favorites.data, recent.data]);
  const newLooks = useMemo(() => new Map(looks.looks.map((look) => [`new ${look.id}`, look])), [looks.looks]);
  const savedLooks = useMemo(
    () =>
      new Map(
        (saved.data?.outfits ?? []).filter(({ items }) => items.length > 0).map((look) => [`saved ${look.id}`, look]),
      ),
    [saved.data],
  );
  const contents = useMemo<MosaicContents>(
    () => ({
      weather: 'weather',
      actions: aiUiEnabled ? ['add', 'suggest'] : ['add'],
      newLooks: looks.isError ? ['retry'] : Array.from(newLooks.keys()),
      savedLooks: Array.from(savedLooks.keys()),
      pieces: Array.from(pieces.keys()),
      fillers: ['wardrobe', 'outfits'],
    }),
    [aiUiEnabled, looks.isError, newLooks, savedLooks, pieces],
  );

  const open = (next: Sheet, show?: Outfit) => (event: React.MouseEvent<HTMLElement>) => {
    if (show) looks.show(show);
    setOrigin(event.currentTarget);
    setSheet(next);
  };

  const shortcut = (href: string, icon: LucideIcon, label: string, className: string) => (
    <Link href={href} className={cn(FOCUS, className)}>
      <ShortcutFace icon={icon} label={label} />
    </Link>
  );

  const render: RenderTile = (key, shape, className) => {
    const tile = cn(className, FOCUS);
    const newLook = newLooks.get(key);
    if (newLook) {
      // Suggestions wait until they are answered, so the ones of earlier days are no longer new.
      const isNew = newLook.status !== 'accepted' && (!newLook.scheduled_for || newLook.scheduled_for >= today);
      const label = newLook.status === 'accepted' ? t('wearing') : isNew ? t('newLook') : t('suggestion');
      return (
        <button
          type="button"
          className={cn(tile, 'bg-secondary text-secondary-foreground')}
          aria-label={`${label}: ${nameOf(newLook)}`}
          onClick={open({ kind: 'look' }, newLook)}
        >
          <LookFace look={newLook} shape={shape} label={label} isNew={isNew} />
        </button>
      );
    }
    const savedLook = savedLooks.get(key);
    if (savedLook) {
      return (
        <button
          type="button"
          className={cn(tile, 'bg-card text-card-foreground')}
          aria-label={`${t('favoriteLook')}: ${nameOf(savedLook)}`}
          onClick={open({ kind: 'saved', id: savedLook.id })}
        >
          <LookFace look={savedLook} shape={shape} label={t('favoriteLook')} />
        </button>
      );
    }
    const piece = pieces.get(key);
    if (piece) {
      return (
        <ItemLink itemId={piece.item.id} className={cn(tile, 'bg-card text-card-foreground')}>
          <PieceFace
            item={piece.item}
            shape={shape}
            label={piece.isFavorite ? t('favoritePiece') : t('fromWardrobe')}
          />
        </ItemLink>
      );
    }
    switch (key) {
      case 'add':
        return shortcut('/dashboard/wardrobe?add=true', Plus, t('addItem'), cn(tile, 'bg-primary text-primary-foreground'));
      case 'suggest':
        return shortcut(
          '/dashboard/suggest',
          Sparkles,
          t('createOutfit'),
          cn(tile, 'mosaic-stripes bg-accent text-accent-foreground'),
        );
      case 'wardrobe':
        return shortcut('/dashboard/wardrobe', Shirt, tNav('wardrobe'), cn(tile, 'bg-card text-card-foreground'));
      case 'outfits':
        return shortcut('/dashboard/outfits', Shirt, tNav('outfits'), cn(tile, 'bg-card text-card-foreground'));
      case 'retry':
        return (
          <button type="button" className={cn(tile, 'bg-secondary text-secondary-foreground')} onClick={looks.retry}>
            <span className="flex flex-1 flex-col justify-between gap-2 p-4">
              <RefreshCw className="h-6 w-6" aria-hidden="true" />
              <span>
                {tHome('looks.loadFailed')} <span className="font-semibold">{tCommon('retry')}</span>
              </span>
            </span>
          </button>
        );
      default:
        if (weather) {
          return (
            <button type="button" className={cn(tile, 'mosaic-sky text-white')} onClick={open({ kind: 'weather' })}>
              <WeatherFace weather={weather} shape={shape} />
            </button>
          );
        }
        return weatherFailed ? (
          shortcut('/dashboard/settings', Cloud, tHome('weather.setLocation'), cn(tile, 'mosaic-sky text-white'))
        ) : (
          <div className={cn(className, 'mosaic-sky')} />
        );
    }
  };

  const openSaved = sheet?.kind === 'saved' ? savedLooks.get(`saved ${sheet.id}`) : undefined;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex items-center justify-between gap-3 pb-4">
        <div className="min-w-0">
          <h1 className={cn(HOME_TITLE, 'text-[clamp(2rem,10.5vw,2.6rem)] font-normal text-foreground')}>{t('welcome')}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDate(today, locale, { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-full bg-card lg:hidden" asChild>
          <Link href="/dashboard/notifications" aria-label={tNav('notifications')}>
            <Bell className="h-5 w-5" strokeWidth={1.5} />
          </Link>
        </Button>
      </div>

      <MosaicBoard contents={contents} motion={motion} paused={sheet !== null} render={render} />

      {sheet?.kind === 'look' && current && (
        <TileSheet title={nameOf(current)} origin={origin} onClose={() => setSheet(null)}>
          <LookPage look={current} looks={looks} onDone={() => setSheet(null)} />
        </TileSheet>
      )}
      {openSaved && (
        <TileSheet title={nameOf(openSaved)} origin={origin} onClose={() => setSheet(null)}>
          <LookPieces look={openSaved} />
          <div className="space-y-4 px-4 pb-8 pt-6">
            <h2 className="break-words text-3xl">{nameOf(openSaved)}</h2>
            {reasonBelowName(openSaved) && <p className="max-w-prose leading-relaxed">{reasonBelowName(openSaved)}</p>}
            <Button size="lg" variant="secondary" className="w-full" asChild>
              <Link href="/dashboard/outfits?filter=my-looks">{t('saved')}</Link>
            </Button>
          </div>
        </TileSheet>
      )}
      {sheet?.kind === 'weather' && weather && (
        <TileSheet title={tHome('weather.title')} origin={origin} onClose={() => setSheet(null)}>
          <div className="mosaic-sky flex min-h-64 items-end gap-4 p-5 text-white">
            <span className="font-heading text-8xl leading-[0.85]">{displayValue(weather.temperature, unit)}°</span>
            <span className="text-lg leading-snug">
              {conditionLabel(weather.condition)}
              <span className="block">
                {tHome('weather.feelsLike', { temp: `${displayValue(weather.feels_like, unit)}°` })}
              </span>
            </span>
          </div>
          <div className="space-y-5 px-4 py-6">
            <WeatherFigures />
            {current ? (
              <>
                <h2 className="text-3xl">{isChosen ? t('wearing') : t('today')}</h2>
                <button
                  type="button"
                  className={cn('flex aspect-[2/1] w-full flex-col overflow-hidden rounded-lg bg-card text-left', FOCUS)}
                  onClick={() => setSheet({ kind: 'look' })}
                >
                  <LookPhotos look={current} shape="wide" />
                  <Caption name={nameOf(current)} label="" />
                </button>
              </>
            ) : (
              aiUiEnabled && (
                <Button size="lg" className="w-full" asChild>
                  <Link href="/dashboard/suggest">{tHome('weather.getOutfitSuggestion')}</Link>
                </Button>
              )
            )}
          </div>
        </TileSheet>
      )}
    </div>
  );
}
