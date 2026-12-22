'use client';

import Image from 'next/image';
import Link from 'next/link';
import { Shirt } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import { useOutfits } from '@/lib/hooks/use-outfits';
import { useTypeLabel } from '@/lib/hooks/use-translated-constants';
import { useUserToday } from '@/lib/hooks/use-user';
import { ItemLink } from '@/lib/item-dialog-context';
import { Outfit } from '@/lib/types';

const MAX_OUTFITS_PER_DAY = 50;

/** A suggestion chosen for today, or a saved look that is worn today. */
export function isTodaysLook(outfit: Outfit): boolean {
  return (
    outfit.status === 'accepted' || (outfit.source === 'manual' && !!outfit.cloned_from_outfit_id)
  );
}

export function TodayLookCard() {
  const t = useTranslations('dashboard.todayLook');
  const typeLabel = useTypeLabel();
  const aiUiEnabled = useAiUiEnabled();
  const today = useUserToday()();
  const { data } = useOutfits({ date_from: today, date_to: today }, 1, MAX_OUTFITS_PER_DAY);

  const look = data?.outfits.find(isTodaysLook);
  if (!look) return null;
  const caption = look.name || look.reasoning;

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <h2 className="text-xl font-semibold text-heading">{t('title')}</h2>
        <div className="grid max-w-lg grid-cols-3 gap-2">
          {look.items.map((item) => {
            const name = item.name || typeLabel(item.type);
            const photo = item.thumbnail_url || item.image_url;
            return (
              <ItemLink key={item.id} itemId={item.id} className="min-w-0 text-center">
                <div className="relative aspect-square overflow-hidden rounded-lg border bg-white">
                  {photo ? (
                    <Image src={photo} alt={name} fill className="object-contain" sizes="33vw" />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-muted">
                      <Shirt className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 break-words text-xs">{name}</p>
              </ItemLink>
            );
          })}
        </div>
        {caption && <p className="text-sm text-muted-foreground">{caption}</p>}
        <div className="grid max-w-lg grid-cols-2 gap-2">
          <Button asChild>
            <Link href={`/dashboard/outfits/${look.id}`}>{t('view')}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={aiUiEnabled ? '/dashboard/suggest' : '/dashboard/outfits'}>
              {t('change')}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
