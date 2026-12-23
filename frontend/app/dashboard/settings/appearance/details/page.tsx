'use client';

import { useTranslations } from 'next-intl';
import { AppearanceDetails } from '@/components/appearance-details';
import { SettingsSubPage } from '@/components/settings/sub-page';

export default function AppearanceDetailsPage() {
  const t = useTranslations('settings.appearance');
  return (
    <SettingsSubPage
      title={t('details.title')}
      description={t('details.description')}
      parent={{ href: '/dashboard/settings/appearance', title: t('title') }}
    >
      <AppearanceDetails />
    </SettingsSubPage>
  );
}
