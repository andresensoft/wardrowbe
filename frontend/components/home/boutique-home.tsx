'use client';

import { useTranslations } from 'next-intl';
import { Hanger } from '@/components/closet/hanger';
import { PhotoWall } from '@/components/closet/photo-wall';
import {
  ChosenBadge,
  HOME_TITLE,
  ItemImage,
  LookDate,
  NoLooks,
  WeatherLine,
  reasonBelowName,
  useLookName,
  useWearLabel,
} from '@/components/home/look-parts';
import { Button } from '@/components/ui/button';
import { garmentGroup, inGroupOrder } from '@/lib/garment-groups';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import type { OutfitItem } from '@/lib/hooks/use-outfits';
import { chunkArray, cn } from '@/lib/utils';

const GARMENTS_PER_RAIL = 2;

const hangs = ({ type }: OutfitItem) => !['shoes', 'accessories'].includes(garmentGroup(type));

export function BoutiqueHome({ looks }: { looks: HomeLooks }) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const wearLabel = useWearLabel();
  const { current, others, today } = looks;
  if (!current) return <NoLooks looks={looks} />;
  const label = wearLabel(current, today);
  const standing = current.items.filter((item) => !hangs(item));

  return (
    <div className="-mx-4 -mt-6 bg-gradient-to-b from-foreground/[0.03] to-transparent pt-6 sm:mx-0 sm:mt-0 sm:rounded-lg">
      <div className="px-4 text-center">
        <h1 className={cn(HOME_TITLE, 'text-3xl font-normal')}>{nameOf(current)}</h1>
        <WeatherLine today={today} className="mt-1" />
        <LookDate look={current} today={today} />
      </div>

      <PhotoWall className="mx-auto mt-4 max-w-xl sm:overflow-hidden sm:rounded-lg">
        {chunkArray(inGroupOrder(current.items.filter(hangs)), GARMENTS_PER_RAIL).map((garments) => (
          <div key={garments[0].id} className="relative mb-2">
            <div className="brass-rail absolute inset-x-0 top-2" aria-hidden="true" />
            <div className="flex justify-center gap-2 px-2">
              {garments.map((item) => (
                <div key={item.id} className="w-[46%]">
                  <Hanger className="relative mx-auto block w-14 text-foreground/70" />
                  <div className="hung-photo relative -mt-1 h-40 sm:h-52">
                    <ItemImage item={item} large />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {standing.length > 0 && (
          <div className="flex justify-center gap-2 px-4">
            {standing.map((item) => (
              <div key={item.id} className="hung-photo relative h-24 min-w-0 max-w-28 flex-1">
                <ItemImage item={item} className="object-bottom" />
              </div>
            ))}
          </div>
        )}
        <div className="wood-floor h-8" aria-hidden="true" />
      </PhotoWall>

      <div className="flex flex-wrap justify-center gap-2.5 bg-background px-4 pt-4">
        {others.length > 0 && (
          <Button variant="outline" size="lg" onClick={looks.showNext}>
            {t('rehang')}
          </Button>
        )}
        {label ? (
          <Button size="lg" disabled={looks.isBusy} onClick={() => looks.wear(current)}>
            {label}
          </Button>
        ) : (
          <ChosenBadge />
        )}
      </div>
      {reasonBelowName(current) && (
        <p className="mx-auto max-w-prose bg-background px-4 pt-4 text-center text-sm text-muted-foreground">
          {reasonBelowName(current)}
        </p>
      )}
    </div>
  );
}
