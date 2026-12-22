'use client';

import { createContext, useContext, useMemo, useState } from 'react';
import { isWhite, type Rgb } from '@/lib/photo-backdrop';
import { cn } from '@/lib/utils';

const PhotoWallContext = createContext<((backdrop: Rgb) => void) | null>(null);

/** Tells the wall a photo hangs on, if any, what the photo's own background is. */
export const usePhotoWall = () => useContext(PhotoWallContext);

/**
 * The wall behind a clothes rail. It takes the background colour of the photos hanging on it, because
 * the page has a colour of its own on which every photo would show as a pale patch. White photos need
 * no such wall: they are multiplied onto whatever is behind them.
 */
export function PhotoWall({ className, children }: { className?: string; children: React.ReactNode }) {
  const [color, setColor] = useState<Rgb | null>(null);
  const report = useMemo(
    () => (backdrop: Rgb) => {
      if (!isWhite(backdrop)) setColor((current) => current ?? backdrop);
    },
    []
  );
  return (
    <PhotoWallContext.Provider value={report}>
      <div
        className={cn('photo-wall', className)}
        style={color ? ({ '--photo-wall': `rgb(${color.join(' ')})` } as React.CSSProperties) : undefined}
      >
        {children}
      </div>
    </PhotoWallContext.Provider>
  );
}
