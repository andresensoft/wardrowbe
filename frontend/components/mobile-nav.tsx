'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Shirt, Sparkles, LayoutGrid, Menu, Settings, UserRound, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isAiRoute } from '@/lib/ai-routes';
import type { Layout } from '@/lib/themes';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import { useTranslations } from 'next-intl';

interface NavEntry {
  name: string;
  href: string;
  icon: LucideIcon;
  isActive: boolean;
}

type NavView = (props: { entries: NavEntry[] }) => React.ReactElement;

const current = ({ isActive }: NavEntry) => (isActive ? 'page' : undefined);

function TabsNav({ entries }: { entries: NavEntry[] }) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background lg:hidden">
      <div className="flex h-16 items-center justify-around">
        {entries.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current(item)}
            className={cn(
              'flex min-w-0 flex-col items-center gap-1 px-1 py-2 text-xs',
              item.isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <item.icon className="h-5 w-5" aria-hidden="true" />
            <span className="max-w-full truncate">{item.name}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

function TextNav({ entries }: { entries: NavEntry[] }) {
  return (
    <nav className="flex gap-5 overflow-x-auto px-4 pt-3 [scrollbar-width:none] sm:px-6 lg:hidden [&::-webkit-scrollbar]:hidden">
      {entries.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={current(item)}
          className={cn(
            'flex min-h-11 shrink-0 items-center border-b-2 font-heading text-lg font-semibold',
            item.isActive
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          )}
        >
          {item.name}
        </Link>
      ))}
    </nav>
  );
}

function PillNav({ entries }: { entries: NavEntry[] }) {
  return (
    <nav className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 gap-1 rounded-control bg-foreground p-1 text-background shadow-lg lg:hidden">
      {entries.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={current(item)}
          aria-label={item.name}
          title={item.name}
          className={cn(
            'flex h-12 w-14 items-center justify-center rounded-lg',
            item.isActive && 'bg-primary text-primary-foreground'
          )}
        >
          <item.icon className="h-5 w-5" aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}

function ThumbNav({ entries }: { entries: NavEntry[] }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open]);

  return (
    <div className="lg:hidden">
      {open && (
        <div
          className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}
      <nav className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2.5">
        {open &&
          entries.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={current(item)}
              onClick={() => setOpen(false)}
              className={cn(
                'flex min-h-12 items-center gap-3 rounded-control px-5 font-medium shadow-lg',
                item.isActive ? 'bg-primary text-primary-foreground' : 'bg-foreground text-background'
              )}
            >
              {item.name}
              <item.icon className="h-5 w-5" aria-hidden="true" />
            </Link>
          ))}
        <button
          type="button"
          onClick={() => setOpen((isOpen) => !isOpen)}
          aria-expanded={open}
          aria-label={open ? t('closeMenu') : t('openMenu')}
          className="flex h-14 w-14 items-center justify-center rounded-control bg-foreground text-background shadow-lg"
        >
          {open ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
        </button>
      </nav>
    </div>
  );
}

function ProfileNav({ entries }: { entries: NavEntry[] }) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto grid h-[4.5rem] max-w-xl grid-cols-4">
        {entries.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current(item)}
            className={cn(
              'relative flex min-w-0 flex-col items-center justify-center gap-1 px-1 text-xs',
              item.isActive
                ? 'text-primary before:absolute before:top-[-1px] before:h-0.5 before:w-11 before:bg-current'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <item.icon className={cn('h-6 w-6', item.isActive && 'fill-current')} strokeWidth={1.5} aria-hidden="true" />
            <span className="max-w-full truncate">{item.name}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

const NAV_VIEWS: Record<Exclude<Layout['navigation'], 'profile'>, NavView> = {
  tabs: TabsNav,
  text: TextNav,
  pill: PillNav,
  thumb: ThumbNav,
};

export function MobileNav({ view = 'tabs' }: { view?: Layout['navigation'] }) {
  const pathname = usePathname();
  const t = useTranslations('nav');
  const aiUiEnabled = useAiUiEnabled();

  const isAt = (...routes: string[]) => routes.some((route) => pathname === route || pathname.startsWith(route + '/'));

  if (view === 'profile') {
    const isHome = pathname === '/dashboard';
    const isWardrobe = isAt('/dashboard/wardrobe');
    const isOutfits = isAt('/dashboard/outfits', '/dashboard/suggest');
    return (
      <ProfileNav
        entries={[
          { name: t('home'), href: '/dashboard', icon: Home, isActive: isHome },
          { name: t('wardrobe'), href: '/dashboard/wardrobe', icon: Shirt, isActive: isWardrobe },
          { name: t('outfits'), href: '/dashboard/outfits', icon: Sparkles, isActive: isOutfits },
          {
            name: t('profile'),
            href: '/dashboard/profile',
            icon: UserRound,
            // Every other page is reached from there.
            isActive: !isHome && !isWardrobe && !isOutfits,
          },
        ]}
      />
    );
  }

  const entries = [    { name: t('dashboard'), href: '/dashboard', icon: Home },
    { name: t('wardrobe'), href: '/dashboard/wardrobe', icon: Shirt },
    { name: t('suggest'), href: '/dashboard/suggest', icon: Sparkles },
    { name: t('outfits'), href: '/dashboard/outfits', icon: LayoutGrid },
    { name: t('settings'), href: '/dashboard/settings', icon: Settings },
  ]
    .filter((item) => aiUiEnabled || !isAiRoute(item.href))
    .map((item) => ({
      ...item,
      isActive: item.href === '/dashboard' ? pathname === '/dashboard' : isAt(item.href),
    }));

  const View = NAV_VIEWS[view];
  return <View entries={entries} />;
}
