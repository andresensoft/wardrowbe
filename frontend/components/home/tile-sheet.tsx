'use client';

import { useCallback, useRef } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

const GROWTH = { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' };

/** A page that grows out of the tile that opened it. */
export function TileSheet({
  title,
  origin,
  onClose,
  children,
}: {
  title: string;
  /** The tile that was tapped, which also gets the focus back. */
  origin: HTMLElement | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('dashboard.mosaic');
  const grown = useRef(false);
  const grow = useCallback(
    (sheet: HTMLDivElement | null) => {
      if (!sheet?.animate || !origin || grown.current) return;
      grown.current = true;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const from = origin.getBoundingClientRect();
      const to = sheet.getBoundingClientRect();
      const insets = [from.top - to.top, to.right - from.right, to.bottom - from.bottom, from.left - to.left];
      const start = insets.map((inset) => `${Math.max(0, inset)}px`).join(' ');
      sheet.animate([{ clipPath: `inset(${start} round var(--radius))` }, { clipPath: 'inset(0)' }], GROWTH);
    },
    [origin],
  );

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] hidden bg-black/60 sm:block" />
        <DialogPrimitive.Content
          ref={grow}
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            origin?.focus({ preventScroll: true });
          }}
          className="fixed inset-0 z-[60] mx-auto overflow-y-auto overscroll-contain bg-background focus:outline-none sm:inset-y-6 sm:max-w-xl sm:rounded-lg"
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          {/* Takes no room of its own, so that the page starts at the very top. */}
          <div className="sticky top-0 z-10 h-0">
            <DialogPrimitive.Close
              aria-label={t('close')}
              className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-background shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
