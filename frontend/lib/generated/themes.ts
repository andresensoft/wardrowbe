// Generated from backend/app/data/themes.json by scripts/gen-shared-data.mjs.
// Do not edit by hand; run `npm run vocab:gen`.
export const SUPPORTED_THEMES = ['original', 'bordeaux', 'sage', 'midnight', 'magazine', 'boutique', 'stack', 'compact'] as const;
export const DEFAULT_THEME = 'original' as const;
export const THEME_LAYOUTS = {
  home: ['cards', 'magazine', 'boutique', 'stack', 'plan'] as const,
  closet: ['cards', 'large', 'rail', 'grid', 'list'] as const,
  navigation: ['tabs', 'text', 'pill', 'thumb'] as const,
} as const;
