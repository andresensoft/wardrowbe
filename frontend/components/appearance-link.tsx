'use client';

import { Palette } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SettingsLink } from '@/components/settings/settings-link';
import { useAppearance } from '@/lib/hooks/use-appearance';

/** The way from the settings to the appearance page, with the design and colour in use. */
export function AppearanceLink() {
  const t = useTranslations('settings.appearance');
  const { design, color } = useAppearance();
  return (
    <SettingsLink
      href="/dashboard/settings/appearance"
      icon={Palette}
      title={t('title')}
      hint={`${t(`designs.${design}`)}, ${t(`colors.${color}`)}`}
    />
  );
}
