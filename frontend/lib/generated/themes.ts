// Generated from backend/app/data/themes.json by scripts/gen-shared-data.mjs.
// Do not edit by hand; run `npm run vocab:gen`.
export const SUPPORTED_THEMES = ['original', 'bordeaux', 'sage', 'midnight', 'cherry', 'sand', 'sunshine', 'cobalt', 'salon'] as const;
export const DEFAULT_THEME = 'original' as const;
export const THEME_DESIGN_CHOICES = ['mosaic', 'boutique', 'magazine', 'standard', 'stack', 'compact'] as const;
export const DEFAULT_DESIGN = 'standard' as const;
export const THEME_FONT_CHOICES = ['clear', 'modern', 'soft', 'classic', 'elegant', 'fashion', 'book', 'timeless', 'salon'] as const;
export const DEFAULT_FONT = 'clear' as const;
export const THEME_CORNERS_CHOICES = ['square', 'slight', 'round', 'extra'] as const;
export const DEFAULT_CORNERS = 'slight' as const;
export const THEME_LAYOUTS = {
  home: ['cards', 'magazine', 'boutique', 'stack', 'plan', 'mosaic'] as const,
  closet: ['cards', 'large', 'rail', 'grid', 'list', 'gallery'] as const,
  navigation: ['tabs', 'text', 'pill', 'thumb', 'profile'] as const,
  outfits: ['cards', 'gallery'] as const,
  motion: ['shuffle', 'stream', 'still'] as const,
} as const;
