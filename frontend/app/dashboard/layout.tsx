'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Sidebar } from '@/components/sidebar';
import { MobileSidebar } from '@/components/mobile-sidebar';
import { MobileNav } from '@/components/mobile-nav';
import { Header } from '@/components/header';
import { AiRouteGuard } from '@/components/ai-route-guard';
import { OfflineIndicator } from '@/components/offline-indicator';
import { UploadQueueIndicator } from '@/components/upload-queue-indicator';
import { ImageLightbox } from '@/components/image-lightbox';
import { ItemDialogProvider } from '@/lib/item-dialog-context';
import { LightboxProvider } from '@/lib/lightbox-context';
import { useAuth } from '@/lib/hooks/use-auth';
import { useLayout } from '@/lib/hooks/use-layout';
import type { Layout } from '@/lib/themes';
import { cn } from '@/lib/utils';

// Room for the navigation that floats over the end of the page. The text menu sits above it instead.
const MAIN_PADDING: Record<Layout['navigation'], string> = {
  tabs: 'pb-[calc(var(--above-tab-bar)+1rem)]',
  text: 'pb-6',
  pill: 'pb-[calc(var(--above-tab-bar)+1rem)]',
  thumb: 'pb-[calc(var(--above-tab-bar)+1rem)]',
  profile: 'pb-[calc(var(--above-tab-bar)+1rem)] max-lg:pt-[max(1.5rem,env(safe-area-inset-top))]',
};

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const t = useTranslations('dashboard');

  const { navigation } = useLayout();
  const { user, isAuthenticated, isLoading, error } = useAuth();

  useEffect(() => {
    // If auth check completed and user is not authenticated, redirect to login
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Check onboarding status from API user
  useEffect(() => {
    if (user && user.onboarding_completed === false) {
      router.push('/onboarding');
    }
  }, [user, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">{t('layout.loading')}</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <LightboxProvider>
      <ItemDialogProvider>
        <div className="min-h-screen bg-background">
          <Sidebar />
          <MobileSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
          <div className="lg:pl-72">
            {/* On phones the profile page stands in for the header and its menu. */}
            <Header
              onMenuClick={() => setSidebarOpen(true)}
              className={navigation === 'profile' ? 'max-lg:hidden' : undefined}
            />
            {navigation === 'text' && <MobileNav view="text" />}
            <main className={cn('pt-6 px-4 sm:px-6 lg:px-8 lg:pb-6 overflow-x-hidden', MAIN_PADDING[navigation])}>
              <AiRouteGuard>{children}</AiRouteGuard>
            </main>
          </div>
          {navigation !== 'text' && <MobileNav view={navigation} />}
          <OfflineIndicator />
          <UploadQueueIndicator />
          <ImageLightbox />
        </div>
      </ItemDialogProvider>
    </LightboxProvider>
  );
}
