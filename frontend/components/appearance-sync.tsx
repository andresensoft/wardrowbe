'use client';

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useUserProfile } from '@/lib/hooks/use-user';
import { applyAppearance, toAppearance } from '@/lib/themes';

function SyncAppearance() {
  const { data: profile } = useUserProfile();
  const isLoaded = profile !== undefined;
  const theme = profile?.color_theme;
  const accent = profile?.accent_color;
  const layout = profile?.theme_layout;

  useEffect(() => {
    if (isLoaded) applyAppearance(toAppearance(theme, accent, layout));
  }, [isLoaded, theme, accent, layout]);

  return null;
}

// Gated on the backend token for the same reason as ProfileLocaleSync. Until the profile arrives
// the page keeps the appearance the server rendered from the cookie.
export function AppearanceSync() {
  const { data: session } = useSession();
  return session?.accessToken ? <SyncAppearance /> : null;
}
