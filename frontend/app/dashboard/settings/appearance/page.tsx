'use client';

import { useTranslations } from 'next-intl';
import { AppearanceSettings } from '@/components/appearance-settings';
import { SettingsSubPage } from '@/components/settings/sub-page';

export default function AppearancePage() {
  const t = useTranslations('settings.appearance');
  return (
    <SettingsSubPage title={t('title')} description={t('description')}>
      <AppearanceSettings />
    </SettingsSubPage>
  );
}
