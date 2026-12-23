'use client';

import { useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  ChosenBadge,
  HOME_TITLE,
  LookBoard,
  LookDate,
  NoLooks,
  WeatherLine,
  reasonBelowName,
  useLookName,
} from '@/components/home/look-parts';
import type { HomeLooks } from '@/lib/hooks/use-home-looks';
import type { Outfit } from '@/lib/hooks/use-outfits';
import { cn } from '@/lib/utils';

const VISIBLE_CARDS = 3;
/** How far a card has to be dragged, in pixels, before letting go answers it. */
export const SWIPE_DISTANCE = 90;
const EXIT_MS = 220;

const STAMP = 'pointer-events-none absolute top-5 rounded-lg px-3 py-1 font-bold';

function LookCard({ look, today, depth, offset, isDragging, ...handlers }: {
  look: Outfit;
  today: string;
  depth: number;
  offset: number;
  isDragging: boolean;
} & Partial<React.HTMLAttributes<HTMLElement>>) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const isTop = depth === 0;
  return (
    <article
      {...handlers}
      aria-hidden={!isTop}
      className={cn(
        'absolute inset-0 flex origin-bottom select-none flex-col overflow-hidden rounded-[calc(var(--radius)*1.25)] border bg-card p-4 text-card-foreground shadow-xl',
        isTop && 'cursor-grab touch-pan-y active:cursor-grabbing',
        !isDragging && 'transition-transform duration-200 motion-reduce:transition-none'
      )}
      style={{
        zIndex: VISIBLE_CARDS - depth,
        transform: isTop
          ? `translateX(${offset}px) rotate(${offset / 16}deg)`
          : `translateY(${depth * 14}px) scale(${1 - depth * 0.05})`,
      }}
    >
      <LookBoard look={look} large={isTop} className="min-h-0 flex-1 overflow-hidden rounded-lg" />
      <h2 className="mt-3 truncate text-xl font-bold">{nameOf(look)}</h2>
      <LookDate look={look} today={today} />
      {reasonBelowName(look) && <p className="line-clamp-2 text-sm text-muted-foreground">{reasonBelowName(look)}</p>}
      {isTop && (
        <>
          <span
            className={cn(STAMP, 'left-5 bg-primary text-primary-foreground')}
            style={{ opacity: Math.max(0, Math.min(1, offset / SWIPE_DISTANCE)) }}
            aria-hidden="true"
          >
            {t('wear')}
          </span>
          <span
            className={cn(STAMP, 'right-5 bg-foreground text-background')}
            style={{ opacity: Math.max(0, Math.min(1, -offset / SWIPE_DISTANCE)) }}
            aria-hidden="true"
          >
            {t('notToday')}
          </span>
        </>
      )}
    </article>
  );
}

export function StackHome({ looks }: { looks: HomeLooks }) {
  const t = useTranslations('dashboard.looks');
  const nameOf = useLookName();
  const { open, today } = looks;
  const startX = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const top = open[0];
  const chosen = looks.looks.find((look) => look.status !== 'pending');

  const answer = (wear: boolean) => {
    if (!top || isLeaving) return;
    setIsLeaving(true);
    setOffset((wear ? 1 : -1) * window.innerWidth);
    setTimeout(() => {
      setOffset(0);
      setIsLeaving(false);
      void (wear ? looks.wear(top) : looks.skip(top));
    }, EXIT_MS);
  };

  const release = (canAnswer: boolean) => {
    if (startX.current === null) return;
    startX.current = null;
    setIsDragging(false);
    if (canAnswer && Math.abs(offset) >= SWIPE_DISTANCE) answer(offset > 0);
    else setOffset(0);
  };

  const chosenLine = chosen && (
    <p className="flex flex-wrap items-center gap-x-2 text-sm">
      <ChosenBadge /> {nameOf(chosen)}
    </p>
  );

  if (!top) {
    return (
      <div>
        {chosenLine}
        <NoLooks looks={looks} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className={cn(HOME_TITLE, 'text-3xl')}>{t('question')}</h1>
      <WeatherLine today={today} className="mt-1" />
      {chosenLine}
      <div className="relative mx-1 mt-4 h-[min(54vh,460px)] min-h-80">
        {open.slice(0, VISIBLE_CARDS).map((look, depth) => (
          <LookCard
            key={look.id}
            look={look}
            today={today}
            depth={depth}
            offset={offset}
            isDragging={isDragging}
            {...(depth === 0 && {
              onPointerDown: (event) => {
                if (isLeaving || !event.isPrimary || event.button !== 0) return;
                startX.current = event.clientX;
                event.currentTarget.setPointerCapture?.(event.pointerId);
                setIsDragging(true);
              },
              onPointerMove: (event) => {
                if (startX.current !== null) setOffset(event.clientX - startX.current);
              },
              onPointerUp: () => release(true),
              // The browser took the touch over, for example to scroll.
              onPointerCancel: () => release(false),
            })}
          />
        ))}
      </div>
      <div className="mt-10 flex justify-center gap-5">
        <button
          type="button"
          onClick={() => answer(false)}
          aria-label={t('notToday')}
          title={t('notToday')}
          className="flex h-16 w-16 items-center justify-center rounded-control bg-card shadow-md"
        >
          <X className="h-7 w-7" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => answer(true)}
          aria-label={t('wear')}
          title={t('wear')}
          className="flex h-16 w-16 items-center justify-center rounded-control bg-primary text-primary-foreground shadow-md"
        >
          <Check className="h-7 w-7" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
