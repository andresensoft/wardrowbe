'use client';

import Link from 'next/link';
import { ChevronRight, Palette } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAppearance } from '@/lib/hooks/use-appearance';

/** The way from the settings to the appearance page, with the design and colour in use. */
export function AppearanceLink() {
  const t = useTranslations('settings.appearance');
  const { design, color } = useAppearance();
  return (
    <Link
      href="/dashboard/settings/appearance"
      className="flex items-center gap-4 rounded-lg border bg-card p-6 text-card-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Palette className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-heading text-xl font-semibold leading-tight">{t('title')}</span>
        <span className="block text-sm text-muted-foreground">
          {t(`designs.${design}`)}, {t(`colors.${color}`)}
        </span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
