'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AppearanceSettings } from '@/components/appearance-settings';

export default function AppearancePage() {
  const t = useTranslations('settings');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/dashboard/settings"
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('title')}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{t('appearance.title')}</h1>
        <p className="text-muted-foreground">{t('appearance.description')}</p>
      </div>
      <AppearanceSettings />
    </div>
  );
}
