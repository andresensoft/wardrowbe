'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/hooks/query-keys';
import { applySessionToken } from '@/lib/hooks/use-session-token';
import { useUserProfile, type UserProfile, type UserProfileUpdate } from '@/lib/hooks/use-user';
import { toAppearance, type Appearance } from '@/lib/themes';

type AppearanceUpdate = Pick<UserProfileUpdate, 'color_theme' | 'accent_color' | 'theme_layout'>;

const APPEARANCE_MUTATION = ['save-appearance'];

// Dragging in the colour picker reports every colour on the way.
export const SAVE_DELAY_MS = 400;

// The cached profile is the single source: AppearanceSync paints whatever it holds, so a change
// shows at once and a failed save is undone by the refetch.
export function useAppearance() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const { data: profile } = useUserProfile();
  const unsaved = useRef<AppearanceUpdate>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const { mutate } = useMutation({
    mutationKey: APPEARANCE_MUTATION,
    // Saves run one after another, so the last choice is also the last one stored.
    scope: { id: APPEARANCE_MUTATION[0] },
    mutationFn: (update: AppearanceUpdate) => {
      applySessionToken(session);
      return api.patch<UserProfile>('/users/me', update);
    },
    onSettled: () => {
      // A refetch before a later save has landed would briefly bring the old theme back.
      const isLast = queryClient.isMutating({ mutationKey: APPEARANCE_MUTATION }) === 1;
      if (isLast && Object.keys(unsaved.current).length === 0) {
        return queryClient.invalidateQueries({ queryKey: queryKeys.userProfile });
      }
    },
  });

  const save = useCallback(() => {
    clearTimeout(timer.current);
    if (Object.keys(unsaved.current).length === 0) return;
    const update = unsaved.current;
    unsaved.current = {};
    mutate(update);
  }, [mutate]);

  // Leaving the page must not drop a choice still waiting to be saved.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => () => saveRef.current(), []);

  const change = useCallback(
    (update: AppearanceUpdate) => {
      void queryClient.cancelQueries({ queryKey: queryKeys.userProfile });
      queryClient.setQueryData<UserProfile>(queryKeys.userProfile, (old) => old && { ...old, ...update });
      unsaved.current = { ...unsaved.current, ...update };
      clearTimeout(timer.current);
      timer.current = setTimeout(save, SAVE_DELAY_MS);
    },
    [queryClient, save],
  );

  const appearance: Appearance = toAppearance(profile?.color_theme, profile?.accent_color, profile?.theme_layout);
  return { ...appearance, change };
}
