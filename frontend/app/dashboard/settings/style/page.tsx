'use client';

import { useTranslations } from 'next-intl';
import { StyleProfileSettings } from '@/components/settings/style-profile-settings';
import { SettingsSubPage } from '@/components/settings/sub-page';

export default function StyleProfilePage() {
  const t = useTranslations('settings.styleProfile');
  return (
    <SettingsSubPage title={t('title')} description={t('description')}>
      <StyleProfileSettings />
    </SettingsSubPage>
  );
}
