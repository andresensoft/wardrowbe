'use client';

import { useState } from 'react';
import Image, { type ImageProps } from 'next/image';
import { usePhotoWall } from '@/components/closet/photo-wall';
import { isWhite, plainBackdrop, readCorners, type Rgb } from '@/lib/photo-backdrop';
import { cn } from '@/lib/utils';

/**
 * A garment photo that fills its tile. The photo is never cropped, so the room left around it takes
 * the colour of the photo's own background, whatever background removal is set to.
 */
export function GarmentImage({ className, alt, ...props }: Omit<ImageProps, 'fill' | 'onLoad' | 'style'>) {
  const [backdrop, setBackdrop] = useState<Rgb | null>(null);
  const reportToWall = usePhotoWall();
  return (
    <Image
      {...props}
      alt={alt}
      fill
      onLoad={(event) => {
        const corners = readCorners(event.currentTarget);
        const color = corners && plainBackdrop(corners);
        setBackdrop(color);
        if (color) reportToWall?.(color);
      }}
      data-backdrop={backdrop && isWhite(backdrop) ? 'white' : undefined}
      className={cn('garment-image object-contain', className)}
      style={backdrop ? { backgroundColor: `rgb(${backdrop.join(' ')})` } : undefined}
    />
  );
}
