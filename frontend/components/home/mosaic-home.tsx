'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, ChevronRight, Cloud, CloudRain, RefreshCw, Snowflake, Sparkles, Sun, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  ChosenBadge,
  HOME_TITLE,
  ItemImage,
  LookDate,
  WeatherFigures,
  lookReason,
  useLookName,
  useTempUnit,
  useWearLabel,
  type PhotoItem,
} from '@/components/home/look-parts';
import { TileSheet } from '@/components/home/tile-sheet';
import { Button } from '@/components/ui/button';
import { inGroupOrder } from '@/lib/garment-groups';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import { useItems } from '@/lib/hooks/use-items';
import { useOutfits, type Outfit } from '@/lib/hooks/use-outfits';
import { useWeatherConditionLabel } from '@/lib/hooks/use-translated-constants';
import { useWeather } from '@/lib/hooks/use-weather';
import { displayValue } from '@/lib/temperature';
import type { CurrentWeather } from '@/lib/types';
import { chunkArray, cn } from '@/lib/utils';

type Sheet = 'weather' | 'look' | 'ideas';

const RECENT_ITEMS = 24;
const PHOTOS_OF_SAVED_LOOK = 4;
const ROWS_OF_A_TILE = 3;
const PHOTOS_OF_A_TILE = 2 * ROWS_OF_A_TILE;

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
const TILE = cn('mosaic-tile relative block w-full overflow-hidden rounded-lg text-left', FOCUS);
const HEADLINE = 'block hyphens-auto break-words font-heading text-[clamp(0.9rem,4.5vw,1.25rem)] leading-[1.1] sm:text-2xl';
const DETAIL = 'mt-1.5 flex items-center gap-0.5 text-xs leading-tight sm:text-sm';
const Arrow = () => <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;

/** One photo per row while there is room for that, and pairs once a look has more than three pieces. */
function inRows(photos: PhotoItem[]): PhotoItem[][] {
  const singles = Math.max(0, 2 * ROWS_OF_A_TILE - photos.length);
  const paired = photos.slice(singles);
  return [...photos.slice(0, singles).map((photo) => [photo]), ...chunkArray(paired, 2)];
}

/** Photos that fill a tile down to its caption, which never covers them. */
function PhotoFace({ photos, children, sideBySide }: { photos: PhotoItem[]; children?: React.ReactNode; sideBySide?: boolean }) {
  return (
    <span className="absolute inset-0 flex flex-col">
      {/* The caption names a tile that has one. */}
      <span className="flex min-h-0 flex-1 flex-col bg-white" aria-hidden={children ? true : undefined}>
        {(sideBySide ? [photos] : inRows(photos)).map((row) => (
          <span key={row[0].id} className="flex min-h-0 flex-1">
            {row.map((photo) => (
              <span key={photo.id} className="relative min-w-0 flex-1">
                <ItemImage item={photo} large />
              </span>
            ))}
          </span>
        ))}
      </span>
      {children && <span className="mosaic-caption shrink-0 p-2.5 text-white sm:p-4">{children}</span>}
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

function LookPage({ look, looks, onDone }: { look: Outfit; looks: HomeLooks; onDone: () => void }) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const label = useWearLabel()(look, looks.today);
  const items = inGroupOrder(look.items);
  return (
    <>
      <div className="grid grid-cols-2 gap-0.5">
        {items.map((item, index) => (
          <Link
            key={item.id}
            href={`/dashboard/wardrobe?item=${item.id}`}
            className={cn(
              'relative block bg-white focus-visible:z-[1]',
              FOCUS,
              index === 0 && items.length % 2 === 1 ? 'col-span-2 aspect-[2/1]' : 'aspect-square',
            )}
          >
            <ItemImage item={item} large />
          </Link>
        ))}
      </div>
      <div className="space-y-4 px-4 pb-8 pt-6">
        <div>
          <h2 className="break-words text-3xl">{nameOf(look)}</h2>
          <LookDate look={look} today={looks.today} />
        </div>
        {lookReason(look) && <p className="max-w-prose leading-relaxed">{lookReason(look)}</p>}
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

/** Tiles that float up and down. Each one opens into a page of its own. */
export function MosaicHome({ looks }: { looks: HomeLooks }) {
  const t = useTranslations('dashboard.mosaic');
  const tHome = useTranslations('dashboard');
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const nameOf = useLookName();
  const conditionLabel = useWeatherConditionLabel();
  const unit = useTempUnit();
  const aiUiEnabled = useAiUiEnabled();
  const { data: weather, isError: weatherFailed } = useWeather();
  const favorites = useItems({ favorite: true, is_archived: false }, 1, 2);
  const recent = useItems({ is_archived: false, sort_by: 'created_at', sort_order: 'desc' }, 1, RECENT_ITEMS);
  const saved = useOutfits({ is_lookbook: true }, 1, 1);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [origin, setOrigin] = useState<HTMLElement | null>(null);

  const { current, others, today } = looks;
  const isChosen = current?.status === 'accepted';
  const photosOf = (look: Outfit | undefined, count: number) => (look ? inGroupOrder(look.items).slice(0, count) : []);
  const favoritePhotos = favorites.data?.items ?? [];
  // Pieces that no other tile shows come first, so that only a small wardrobe repeats itself.
  const shown = new Set([...favoritePhotos, ...looks.looks.flatMap(({ items }) => items)].map(({ id }) => id));
  const pieces = recent.data?.items ?? [];
  const spare = [...pieces.filter(({ id }) => !shown.has(id)), ...pieces.filter(({ id }) => shown.has(id))];
  const savedLook = saved.data?.outfits[0];

  const open = (next: Sheet) => (event: React.MouseEvent<HTMLElement>) => {
    setOrigin(event.currentTarget);
    setSheet(next);
  };
  const openLook = (look: Outfit) => (event: React.MouseEvent<HTMLElement>) => {
    looks.show(look);
    open('look')(event);
  };

  // A tile without a caption shows an idea, or pieces of the wardrobe while there are not enough ideas.
  const pictureTile = (look: Outfit | undefined, pieces: PhotoItem[], className: string) => {
    if (look) {
      return (
        <button type="button" className={cn(TILE, className)} aria-label={nameOf(look)} onClick={openLook(look)}>
          <PhotoFace photos={photosOf(look, pieces.length || 2)} />
        </button>
      );
    }
    if (pieces.length === 0) return null;
    return (
      <Link href={`/dashboard/wardrobe?item=${pieces[0].id}`} className={cn(TILE, className)}>
        <PhotoFace photos={pieces} />
      </Link>
    );
  };

  const lookTile = current ? (
    <button type="button" className={cn(TILE, 'aspect-[113/390]')} onClick={open('look')}>
      <PhotoFace photos={photosOf(current, PHOTOS_OF_A_TILE)}>
        <span className={HEADLINE}>{isChosen ? t('wearing') : t('today')}</span>
        <span className={DETAIL}>{isChosen ? nameOf(current) : t('todayHint')}</span>
      </PhotoFace>
    </button>
  ) : looks.isError ? (
    <button
      type="button"
      className={cn(TILE, 'flex aspect-[113/250] flex-col justify-end gap-3 bg-secondary p-2.5 text-secondary-foreground')}
      onClick={looks.retry}
    >
      <RefreshCw className="h-6 w-6" aria-hidden="true" />
      <span>{tHome('looks.loadFailed')}</span>
      <span className="font-semibold">{tCommon('retry')}</span>
    </button>
  ) : (
    <Link
      href={aiUiEnabled ? '/dashboard/suggest' : '/dashboard/outfits'}
      className={cn(TILE, 'flex aspect-[113/250] flex-col justify-end gap-3 bg-primary p-2.5 text-primary-foreground')}
    >
      <Sparkles className="h-6 w-6" aria-hidden="true" />
      <span className={HEADLINE}>{aiUiEnabled ? tHome('weather.getOutfitSuggestion') : tNav('outfits')}</span>
    </Link>
  );

  const weatherTile = weather ? (
    <button
      type="button"
      className={cn(TILE, 'mosaic-sky flex aspect-[116/206] min-h-[196px] flex-col p-3 text-white sm:p-5')}
      onClick={open('weather')}
    >
      <WeatherIcon weather={weather} />
      <span className="mt-1 font-heading text-4xl leading-none sm:text-6xl">{displayValue(weather.temperature, unit)}°</span>
      <span className="mt-1 line-clamp-2 break-words text-sm leading-tight sm:text-base">{conditionLabel(weather.condition)}</span>
      <span className="mt-auto flex items-end justify-between border-t border-white/30 pt-2 text-sm leading-snug sm:text-base">
        <span>
          {tHome('nextScheduled.today')}
          {weather.temp_max != null && weather.temp_min != null && (
            <span className="block whitespace-nowrap">
              {displayValue(weather.temp_max, unit)}° / {displayValue(weather.temp_min, unit)}°
            </span>
          )}
        </span>
        <Arrow />
      </span>
    </button>
  ) : weatherFailed ? (
    <Link
      href="/dashboard/settings"
      className={cn(TILE, 'mosaic-sky flex aspect-[116/160] flex-col justify-between p-3 text-white')}
    >
      <Cloud className="h-8 w-8" strokeWidth={1.5} aria-hidden="true" />
      <span className="text-sm">{tHome('weather.setLocation')}</span>
    </Link>
  ) : (
    <div className={cn(TILE, 'mosaic-sky aspect-[116/206]')} />
  );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center justify-between gap-3 pb-5">
        <div className="min-w-0">
          <h1 className={cn(HOME_TITLE, 'text-4xl font-normal text-foreground')}>{t('welcome')}</h1>
          <p className="mt-1 text-muted-foreground">{t('subtitle')}</p>
        </div>
        <div className="flex shrink-0 gap-1 lg:hidden">
          <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full" asChild>
            <Link href="/dashboard/notifications" aria-label={tNav('notifications')}>
              <Bell className="h-6 w-6" strokeWidth={1.5} />
            </Link>
          </Button>
          <Button variant="secondary" size="icon" className="h-11 w-11 rounded-full" asChild>
            <Link href="/dashboard/profile" aria-label={tNav('profile')}>
              <UserRound className="h-6 w-6" strokeWidth={1.5} />
            </Link>
          </Button>
        </div>
      </div>

      <div className={cn('mosaic', sheet && 'mosaic-paused')}>
        <div className="mosaic-column">
          {weatherTile}
          {pictureTile(undefined, spare.slice(0, 1), 'aspect-[116/160]')}
          {aiUiEnabled && (
            <Link
              href="/dashboard/suggest"
              className={cn(TILE, 'mosaic-label border-2 border-background bg-accent px-2.5 py-3 text-accent-foreground')}
            >
              <span className={HEADLINE}>{t('suggest')}</span>
              <span className={cn(DETAIL, 'justify-between')}>
                {t('suggestHint')}
                <Arrow />
              </span>
            </Link>
          )}
          {pictureTile(others[0], spare.slice(1, 3), 'aspect-[116/270]')}
        </div>

        <div className="mosaic-rest">
          <div className="flex items-start gap-2 sm:gap-4">
            <div className="mosaic-column">
              {lookTile}
              {others.length > 0 ? (
                <button type="button" className={cn(TILE, 'aspect-[113/290]')} onClick={open('ideas')}>
                  <PhotoFace photos={photosOf(others[others.length - 1], 2)}>
                    <span className={HEADLINE}>{t('ideas')}</span>
                    <span className={DETAIL}>
                      {t('ideaCount', { count: others.length })}
                      <Arrow />
                    </span>
                  </PhotoFace>
                </button>
              ) : (
                pictureTile(undefined, spare.slice(6, 8), 'aspect-[113/226]')
              )}
            </div>
            <div className="mosaic-column">
              {favoritePhotos.length > 0 ? (
                <Link
                  href="/dashboard/wardrobe?favorite=true"
                  className={cn(TILE, favoritePhotos.length > 1 ? 'aspect-[113/280]' : 'aspect-[113/190]')}
                >
                  <PhotoFace photos={favoritePhotos}>
                    <span className={HEADLINE}>{t('favorites')}</span>
                    <span className={DETAIL}>
                      {t('pieces', { count: favorites.data?.total ?? favoritePhotos.length })}
                      <Arrow />
                    </span>
                  </PhotoFace>
                </Link>
              ) : (
                pictureTile(undefined, spare.slice(8, 10), 'aspect-[113/226]')
              )}
              {pictureTile(others[1], spare.slice(3, 5), 'aspect-[113/240]')}
              {pictureTile(undefined, spare.slice(5, 6), 'aspect-[113/140]')}
            </div>
          </div>
          {savedLook && savedLook.items.length > 0 && (
            <div className="mosaic-wide">
              <Link href="/dashboard/outfits?filter=my-looks" className={cn(TILE, 'aspect-[234/150]')}>
                <PhotoFace photos={photosOf(savedLook, PHOTOS_OF_SAVED_LOOK)} sideBySide>
                  <span className={HEADLINE}>{t('saved')}</span>
                </PhotoFace>
              </Link>
            </div>
          )}
        </div>
      </div>

      {sheet === 'look' && current && (
        <TileSheet title={nameOf(current)} origin={origin} onClose={() => setSheet(null)}>
          <LookPage look={current} looks={looks} onDone={() => setSheet(null)} />
        </TileSheet>
      )}
      {sheet === 'weather' && weather && (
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
                  className={cn('relative block aspect-[2/1] w-full overflow-hidden rounded-lg text-left', FOCUS)}
                  onClick={() => setSheet('look')}
                >
                  <PhotoFace photos={photosOf(current, 4)} sideBySide>
                    <span className={HEADLINE}>{nameOf(current)}</span>
                  </PhotoFace>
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
      {sheet === 'ideas' && (
        <TileSheet title={t('ideas')} origin={origin} onClose={() => setSheet(null)}>
          <div className="space-y-4 px-4 pb-8 pt-6">
            <h2 className="pr-14 text-3xl">{t('ideas')}</h2>
            {others.map((look) => (
              <button
                key={look.id}
                type="button"
                className={cn('relative block aspect-[3/2] w-full overflow-hidden rounded-lg text-left', FOCUS)}
                onClick={() => {
                  looks.show(look);
                  setSheet('look');
                }}
              >
                <PhotoFace photos={photosOf(look, 4)} sideBySide>
                  <span className={HEADLINE}>{nameOf(look)}</span>
                  <LookDateLine look={look} today={today} />
                </PhotoFace>
              </button>
            ))}
          </div>
        </TileSheet>
      )}
    </div>
  );
}

const LookDateLine = ({ look, today }: { look: Outfit; today: string }) => (
  <span className="[&>span]:text-white">
    <LookDate look={look} today={today} />
  </span>
);
