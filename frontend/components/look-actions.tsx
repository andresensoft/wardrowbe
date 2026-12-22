'use client';

import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useDescribeError } from '@/lib/errors';
import { useCloneToLookbook } from '@/lib/hooks/use-studio';
import { Outfit } from '@/lib/types';
import { cn, formatDate } from '@/lib/utils';

const MAX_NAME_LENGTH = 100;
const DONE = 'border-transparent bg-accent text-accent-foreground disabled:opacity-100';

interface LookActionsProps {
  outfit: Outfit;
  /** The look was chosen for today, so it can only be saved or followed by a new search. */
  chosen: boolean;
  /** Other suggestions are on the page, so a new search replaces them all. */
  hasAlternatives: boolean;
  onWearToday: () => Promise<void>;
  onReject: () => void;
  onFindOther: () => void;
}

export function LookActions({
  outfit,
  chosen,
  hasAlternatives,
  onWearToday,
  onReject,
  onFindOther,
}: LookActionsProps) {
  const t = useTranslations('suggest.look');
  const locale = useLocale();
  const describeError = useDescribeError();
  const clone = useCloneToLookbook(outfit.id);
  const [choosing, setChoosing] = useState(false);
  const saved = clone.isSuccess;
  const busy = choosing || clone.isPending;

  const handleWearToday = async () => {
    setChoosing(true);
    try {
      await onWearToday();
    } finally {
      setChoosing(false);
    }
  };

  const handleSave = async () => {
    const date = formatDate(new Date(), locale, { month: 'short', day: 'numeric' });
    const name = outfit.reasoning || outfit.name || t('defaultName', { date });
    try {
      await clone.mutateAsync({ name: name.slice(0, MAX_NAME_LENGTH) });
    } catch (error) {
      toast.error(describeError(error, t('saveFailed')));
    }
  };

  return (
    <div className="space-y-2">
      <Button
        size="lg"
        className={cn('w-full gap-2', chosen && DONE)}
        disabled={chosen || busy}
        onClick={handleWearToday}
      >
        {choosing && <Loader2 className="h-4 w-4 animate-spin" />}
        {chosen && <Check className="h-4 w-4" />}
        {chosen ? t('chosen') : t('wearToday')}
      </Button>
      <Button
        size="lg"
        variant="outline"
        className={cn('w-full gap-2', saved && DONE)}
        disabled={saved || busy}
        onClick={handleSave}
      >
        {clone.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
        {saved && <Check className="h-4 w-4" />}
        {saved ? t('saved') : t('save')}
      </Button>
      <div className={cn('grid gap-2 pt-2', !chosen && 'grid-cols-2')}>
        <Button variant="outline" disabled={busy} onClick={onFindOther}>
          {chosen ? t('findAnother') : hasAlternatives ? t('newLooks') : t('anotherLook')}
        </Button>
        {!chosen && (
          <Button variant="outline" disabled={busy} onClick={onReject}>
            {t('notForMe')}
          </Button>
        )}
      </div>
    </div>
  );
}
