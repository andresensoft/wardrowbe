'use client';

import { useTranslations } from 'next-intl';
import {
  ChosenBadge,
  HOME_TITLE,
  LookBoard,
  LookDate,
  NoLooks,
  WeatherLine,
  lookReason,
  useLookName,
  useWearLabel,
} from '@/components/home/look-parts';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import { cn } from '@/lib/utils';

const TEXT_ACTION =
  'min-h-11 border-b-2 border-primary font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export function MagazineHome({ looks }: { looks: HomeLooks }) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const wearLabel = useWearLabel();
  const { current, others, today } = looks;
  if (!current) return <NoLooks looks={looks} />;
  const label = wearLabel(current, today);

  return (
    <div className="-mx-4 sm:mx-0">
      <div className="lg:grid lg:grid-cols-2 lg:items-center lg:gap-10">
        <div className="px-4 pb-4 sm:px-0 lg:order-2">
          <WeatherLine today={today} />
          <h1 className={cn(HOME_TITLE, 'mt-2 break-words text-5xl lg:text-7xl')}>{nameOf(current)}</h1>
          <LookDate look={current} today={today} />
        </div>
        <div className="magazine-frame bg-primary p-2.5 lg:order-1 lg:row-span-2">
          <LookBoard look={current} large className="h-[min(112vw,560px)]" />
        </div>
        <div className="space-y-3 px-4 pt-5 sm:px-0 lg:order-3">
          {lookReason(current) && <p className="max-w-prose leading-relaxed">{lookReason(current)}</p>}
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {label ? (
              <button type="button" className={TEXT_ACTION} disabled={looks.isBusy} onClick={() => looks.wear(current)}>
                {label}
              </button>
            ) : (
              <ChosenBadge />
            )}
            {others.length > 0 && (
              <button type="button" className={TEXT_ACTION} onClick={looks.showNext}>
                {t('another')}
              </button>
            )}
          </div>
        </div>
      </div>

      {others.length > 0 && (
        <section className="mt-10">
          <h2 className="px-4 text-2xl font-bold sm:px-0">{t('more')}</h2>
          <div className="mt-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:px-0 [&::-webkit-scrollbar]:hidden">
            {others.map((look) => (
              <button
                key={look.id}
                type="button"
                onClick={() => {
                  looks.show(look);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="w-[62%] max-w-64 shrink-0 snap-start text-left"
              >
                <LookBoard look={look} className="h-60 rounded-lg bg-card p-1" />
                <span className="mt-2 block font-heading text-lg">{nameOf(look)}</span>
                <LookDate look={look} today={today} />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
