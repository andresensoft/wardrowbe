'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { useDescribeError } from '@/lib/errors';
import { useAcceptOutfit, useOutfits, usePendingOutfits, useSkipOutfit, type Outfit } from '@/lib/hooks/use-outfits';
import { useUserProfile, useUserToday } from '@/lib/hooks/use-user';

const LOOK_LIMIT = 10;

/** The looks a home page offers: the one already chosen for today first, then those still open. */
export function useHomeLooks() {
  const t = useTranslations('dashboard');
  const describeError = useDescribeError();
  const { isLoading: profileLoading } = useUserProfile();
  const today = useUserToday()();
  const pending = usePendingOutfits(LOOK_LIMIT);
  const chosen = useOutfits({ status: 'accepted', date_from: today, date_to: today }, 1, 1);
  const accept = useAcceptOutfit();
  const skip = useSkipOutfit();
  const [currentId, setCurrentId] = useState<string | null>(null);
  // Answered here already, so they leave the page before the refetch confirms it.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());

  const open = useMemo(
    () => (pending.data?.outfits ?? []).filter((look) => look.items.length > 0 && !answered.has(look.id)),
    [pending.data, answered],
  );
  const looks = useMemo(() => {
    const worn = (chosen.data?.outfits ?? []).filter((look) => look.items.length > 0);
    return [...worn, ...open.filter((look) => worn.every(({ id }) => id !== look.id))];
  }, [chosen.data, open]);

  const index = Math.max(0, looks.findIndex((look) => look.id === currentId));

  const answer = async (look: Outfit, wear: boolean) => {
    setAnswered((ids) => new Set(ids).add(look.id));
    try {
      await (wear ? accept : skip).mutateAsync(look.id);
      if (wear) setCurrentId(null);
      toast.success(t(wear ? 'looks.worn' : 'looks.skipped'));
    } catch (error) {
      setAnswered((ids) => new Set(Array.from(ids).filter((id) => id !== look.id)));
      toast.error(describeError(error, t(wear ? 'pendingOutfits.acceptFailed' : 'pendingOutfits.dismissFailed')));
    }
  };

  return {
    looks,
    /** Without the look already chosen for today. */
    open,
    current: looks[index] as Outfit | undefined,
    others: looks.filter((_, position) => position !== index),
    today,
    isLoading: profileLoading || pending.isLoading || chosen.isLoading,
    isError: pending.isError,
    retry: () => void pending.refetch(),
    isBusy: accept.isPending || skip.isPending,
    show: (look: Outfit) => setCurrentId(look.id),
    showNext: () => setCurrentId(looks[(index + 1) % looks.length]?.id ?? null),
    wear: (look: Outfit) => answer(look, true),
    skip: (look: Outfit) => answer(look, false),
  };
}

export type HomeLooks = ReturnType<typeof useHomeLooks>;
