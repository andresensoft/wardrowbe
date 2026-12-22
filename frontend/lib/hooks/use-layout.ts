'use client';

import { useUserProfile } from '@/lib/hooks/use-user';
import { APPEARANCE_COOKIE, parseAppearance, resolveLayout, toAppearance, type Layout } from '@/lib/themes';

function readAppearanceCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined;
  return document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${APPEARANCE_COOKIE}=`))
    ?.slice(APPEARANCE_COOKIE.length + 1);
}

// Until the profile arrives the cookie stands in, as it does for the colours. Only for pages behind
// the sign-in check: those render nothing on the server, which would not see the same cookie here.
export function useLayout(): Layout {
  const { data: profile } = useUserProfile();
  return resolveLayout(
    profile
      ? toAppearance(profile.color_theme, profile.accent_color, profile.theme_layout)
      : parseAppearance(readAppearanceCookie()),
  );
}
