'use client';

import { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { isUnauthorized, useDescribeError } from '@/lib/errors';
import { useCropImage } from '@/lib/hooks/use-items';
import { BOX_HANDLES, moveBox, resizeBox, type Box, type Handle } from '@/lib/split-boxes';

interface Drag {
  mode: 'move' | Handle;
  startX: number;
  startY: number;
  start: Box;
}

const WHOLE_PHOTO: Box = { left: 0, top: 0, width: 1, height: 1 };

/** Lets the user pull the corners of the photo in to what should stay. */
export function CropPhotoDialog({
  itemId,
  imageUrl,
  hasBackup,
  onClose,
}: {
  itemId: string;
  imageUrl: string;
  /** Whether the whole photo can be brought back later. */
  hasBackup: boolean;
  onClose: () => void;
}) {
  const t = useTranslations('wardrobe.itemDetail');
  const tc = useTranslations('common');
  const describeError = useDescribeError();
  const crop = useCropImage();
  const [box, setBox] = useState(WHOLE_PHOTO);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  const begin = (event: React.PointerEvent, mode: Drag['mode']) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { mode, startX: event.clientX, startY: event.clientY, start: box };
  };

  const update = (event: React.PointerEvent) => {
    const active = drag.current;
    const rect = frame.current?.getBoundingClientRect();
    if (!active || !rect || rect.width === 0 || rect.height === 0) return;
    const dx = (event.clientX - active.startX) / rect.width;
    const dy = (event.clientY - active.startY) / rect.height;
    setBox(
      active.mode === 'move' ? moveBox(active.start, dx, dy) : resizeBox(active.start, active.mode, dx, dy),
    );
  };

  const end = () => {
    drag.current = null;
  };

  const handleCrop = async () => {
    try {
      await crop.mutateAsync({ id: itemId, box });
      toast.success(t('actions.imageCropped'));
      onClose();
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(describeError(error, t('actions.imageCropError')));
    }
  };

  const isWhole = box.width === 1 && box.height === 1;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('titles.crop')}</DialogTitle>
          <DialogDescription>
            {t('crop.hint')} {hasBackup ? t('crop.undoable') : t('crop.permanent')}
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-center rounded-md bg-muted p-5">
          <div ref={frame} className="relative inline-block max-w-full touch-none select-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl} alt="" draggable={false} className="block max-h-[50vh] w-auto max-w-full" />
            <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
              <div
                className="absolute shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]"
                style={{
                  left: `${box.left * 100}%`,
                  top: `${box.top * 100}%`,
                  width: `${box.width * 100}%`,
                  height: `${box.height * 100}%`,
                }}
              />
            </div>
            <div
              data-testid="crop-box"
              className="absolute cursor-move border-2 border-primary"
              style={{
                left: `${box.left * 100}%`,
                top: `${box.top * 100}%`,
                width: `${box.width * 100}%`,
                height: `${box.height * 100}%`,
              }}
              onPointerDown={(event) => begin(event, 'move')}
              onPointerMove={update}
              onPointerUp={end}
              onPointerCancel={end}
            >
              {BOX_HANDLES.map(({ handle, className }) => (
                <div
                  key={handle}
                  data-testid={`crop-${handle}`}
                  // The dot is small, the area a finger can hit around it is not.
                  className={`absolute h-4 w-4 rounded-full border-2 border-background bg-primary before:absolute before:-inset-3 before:content-[''] ${className}`}
                  onPointerDown={(event) => begin(event, handle)}
                  onPointerMove={update}
                  onPointerUp={end}
                  onPointerCancel={end}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            {tc('cancel')}
          </Button>
          <Button className="flex-1" onClick={handleCrop} disabled={isWhole || crop.isPending}>
            {crop.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('titles.crop')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
