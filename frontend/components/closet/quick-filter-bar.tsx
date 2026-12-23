'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { QuickFilter } from '@/lib/hooks/use-plugins';
import { cn } from '@/lib/utils';

/** The buttons that plugins add next to the filter button. One is on at a time; a second tap turns it off. */
export function QuickFilterBar({
  filters,
  activeId,
  onPick,
  children,
}: {
  filters: QuickFilter[];
  activeId: string | null;
  onPick: (id: string | null) => void;
  /** The button for all other filters, which stays in place while the row scrolls. */
  children: React.ReactNode;
}) {
  const t = useTranslations('wardrobe');
  const row = useRef<HTMLDivElement>(null);
  const [atEnd, setAtEnd] = useState(true);

  const checkEnd = useCallback(() => {
    const el = row.current;
    if (el) setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    checkEnd();
    window.addEventListener('resize', checkEnd);
    return () => window.removeEventListener('resize', checkEnd);
  }, [checkEnd, filters]);

  // Also on arrival, because a shared or reloaded address can name a button that is out of sight.
  useEffect(() => {
    const el = row.current;
    const active = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && active) {
      el.scrollTo?.({ left: active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2 });
    }
  }, [activeId]);

  return (
    <div className="-mr-4 flex gap-2 sm:mr-0">
      {children}
      <div
        ref={row}
        role="group"
        aria-label={t('quickFilters')}
        onScroll={checkEnd}
        className={cn(
          'relative flex min-w-0 gap-2 overflow-x-auto scroll-smooth pr-4 [scrollbar-width:none] motion-reduce:scroll-auto sm:pr-0 [&::-webkit-scrollbar]:hidden',
          !atEnd && '[mask-image:linear-gradient(90deg,#000_calc(100%_-_2rem),transparent)]'
        )}
      >
        {filters.map(({ id, title }) => {
          const active = id === activeId;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(active ? null : id)}
              className={cn(
                'inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                // No hover colour on touch screens, where it would stay on a button just turned off.
                active
                  ? 'border-primary bg-primary text-primary-foreground focus-visible:ring-primary-foreground'
                  : 'border-input bg-card text-card-foreground [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-accent-foreground'
              )}
            >
              {title}
              {active && <X className="-mr-1 h-4 w-4" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
