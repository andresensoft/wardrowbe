'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useUserProfile } from '@/lib/hooks/use-user';
import { applyAppearance, toAppearance } from '@/lib/themes';

function SyncAppearance() {
  const { data: profile } = useUserProfile();

  useEffect(() => {
    if (profile) applyAppearance(toAppearance(profile));
  }, [profile]);

  return null;
}

// Gated on the backend token for the same reason as ProfileLocaleSync. Until the profile arrives
// the page keeps the appearance the server rendered from the cookie.
export function AppearanceSync() {
  const { data: session } = useSession();
  return session?.accessToken ? <SyncAppearance /> : null;
}
