'use client';

import { useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Droplets, Heart, X, type LucideIcon } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { DialogOverlay, DialogPortal } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useItemTypes } from '@/lib/hooks/use-items';
import type { QuickFilter } from '@/lib/hooks/use-plugins';
import { useTypeLabel } from '@/lib/hooks/use-translated-constants';
import { quickFilterFields } from '@/lib/quick-filters';
import { cn } from '@/lib/utils';

function SwitchRow({
  icon: Icon,
  label,
  checked,
  onChange,
}: {
  icon: LucideIcon;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-[3.25rem] cursor-pointer items-center gap-3 border-t">
      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span className="min-w-0 flex-1">{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

interface FilterSheetProps {
  /** The button that opened the window, which gets the focus back. */
  opener: React.RefObject<HTMLButtonElement>;
  onClose: () => void;
  quickFilter: QuickFilter | undefined;
  type: string | null;
  onType: (type: string | null) => void;
  favorite: boolean;
  onFavorite: (favorite: boolean) => void;
  needsWash: boolean;
  onNeedsWash: (needsWash: boolean) => void;
  pageSize: number;
  pageSizes: number[];
  onPageSize: (pageSize: number) => void;
  /** How many items the current choice finds, undefined while they load. */
  total: number | undefined;
  onReset: () => void;
}

/** All filters that have no button of their own. A choice applies at once, behind the window. */
export function FilterSheet({
  opener,
  onClose,
  quickFilter,
  type,
  onType,
  favorite,
  onFavorite,
  needsWash,
  onNeedsWash,
  pageSize,
  pageSizes,
  onPageSize,
  total,
  onReset,
}: FilterSheetProps) {
  const t = useTranslations('wardrobe');
  const locale = useLocale();
  const typeLabel = useTypeLabel();
  const { data: types } = useItemTypes(quickFilterFields(quickFilter));
  // The last count stays on the button until the next one is known.
  const [shown, setShown] = useState(total ?? 0);
  if (total !== undefined && total !== shown) setShown(total);

  const options = (types ?? [])
    .map(({ type: value, count }) => ({ value, count, label: typeLabel(value) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPortal>
        <DialogOverlay className="bg-black/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus({ preventScroll: true });
          }}
          className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-lg border-t bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-lg focus:outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom-10 data-[state=open]:fade-in-0 motion-reduce:animate-none sm:bottom-auto sm:left-1/2 sm:right-auto sm:top-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg sm:border sm:p-6 sm:data-[state=open]:slide-in-from-bottom-0"
        >
          <div className="flex items-center justify-between gap-3">
            <DialogPrimitive.Title className="text-2xl font-semibold leading-tight">
              {t('moreFilters.title')}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <Button variant="outline" size="icon" className="h-11 w-11 shrink-0" aria-label={t('moreFilters.close')}>
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </DialogPrimitive.Close>
          </div>

          {(options.length > 1 || type !== null) && (
            <div className="mt-3" role="group" aria-labelledby="filter-types">
              <p id="filter-types" className="mb-2 text-sm font-semibold">
                {quickFilter ? t('moreFilters.typeIn', { name: quickFilter.title }) : t('moreFilters.type')}
              </p>
              <div className="flex flex-wrap gap-2">
                {options.map(({ value, count, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={value === type}
                    onClick={() => onType(value === type ? null : value)}
                    className={cn(
                      'inline-flex h-11 items-center gap-1.5 rounded-md border px-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                      value === type
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-input bg-card text-card-foreground [@media(hover:hover)]:hover:bg-accent [@media(hover:hover)]:hover:text-accent-foreground'
                    )}
                  >
                    {label}
                    <span className="text-sm opacity-80">{count}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-4">
            <SwitchRow icon={Heart} label={t('moreFilters.favoritesOnly')} checked={favorite} onChange={onFavorite} />
            <SwitchRow icon={Droplets} label={t('needsWash')} checked={needsWash} onChange={onNeedsWash} />
            <div className="flex min-h-[3.75rem] items-center justify-between gap-3 border-y">
              <span id="filter-page-size">{t('moreFilters.perPage')}</span>
              <Select value={String(pageSize)} onValueChange={(value) => onPageSize(Number(value))}>
                <SelectTrigger className="h-11 w-24" aria-labelledby="filter-page-size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pageSizes.map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4 flex gap-2.5">
            <Button
              variant="outline"
              className="h-12 px-4"
              disabled={!type && !favorite && !needsWash}
              onClick={onReset}
            >
              {t('moreFilters.reset')}
            </Button>
            <Button className="h-12 min-w-0 flex-1 px-3" onClick={onClose}>
              {t('moreFilters.show', { count: shown })}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}
