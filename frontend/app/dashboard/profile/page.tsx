'use client';

import Link from 'next/link';
import {
  BarChart3,
  Bell,
  Brain,
  ChevronRight,
  Globe,
  Heart,
  HeartHandshake,
  History,
  Layers,
  LogOut,
  Palette,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { isAiRoute } from '@/lib/ai-routes';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import { useSignOut } from '@/lib/hooks/use-sign-out';
import { cn } from '@/lib/utils';

const ROW = 'flex min-h-[3.25rem] w-full items-center gap-4 text-left';
const PRESSABLE = 'rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function RowContent({ icon: Icon, name }: { icon: LucideIcon; name: string }) {
  return (
    <>
      <Icon className="h-6 w-6 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">{name}</span>
    </>
  );
}

function LinkRow({ href, ...content }: { href: string; icon: LucideIcon; name: string }) {
  return (
    <li>
      <Link href={href} className={cn(ROW, PRESSABLE)}>
        <RowContent {...content} />
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

function Rows({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      <ul className="divide-y rounded-lg bg-card px-4 text-card-foreground">{children}</ul>
    </section>
  );
}

/** Everything the bar at the bottom of the phone has no room for. */
export default function ProfilePage() {
  const t = useTranslations('nav');
  const tAppearance = useTranslations('settings.appearance');
  const aiUiEnabled = useAiUiEnabled();
  const signOut = useSignOut();

  const more = [
    { href: '/dashboard/wardrobe?favorite=true', icon: Heart, name: t('profilePage.favorites') },
    { href: '/dashboard/history', icon: History, name: t('history') },
    { href: '/dashboard/pairings', icon: Layers, name: t('pairings') },
    { href: '/dashboard/family', icon: Users, name: t('family') },
    { href: '/dashboard/family/feed', icon: HeartHandshake, name: t('familyFeed') },
    { href: '/dashboard/analytics', icon: BarChart3, name: t('analytics') },
    { href: '/dashboard/learning', icon: Brain, name: t('aiLearning') },
  ].filter(({ href }) => aiUiEnabled || !isAiRoute(href));

  return (
    <div className="mx-auto max-w-2xl space-y-7">
      <h1 className="text-4xl font-normal text-foreground">{t('profile')}</h1>
      <Link
        href="/dashboard/settings/style"
        className={cn('flex min-h-36 items-center gap-3 bg-accent p-5 text-accent-foreground', PRESSABLE, 'rounded-lg')}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-balance font-heading text-3xl leading-tight">{t('profilePage.style')}</span>
          <span className="mt-2 block text-sm">{t('profilePage.styleHint')}</span>
        </span>
        <ChevronRight className="h-6 w-6 shrink-0" strokeWidth={1.5} aria-hidden="true" />
      </Link>
      <Rows title={t('profilePage.app')}>
        <LinkRow href="/dashboard/notifications" icon={Bell} name={t('notifications')} />
        <LinkRow href="/dashboard/settings/appearance" icon={Palette} name={tAppearance('title')} />
        <LinkRow href="/dashboard/settings" icon={Settings} name={t('settings')} />
        <li className={cn(ROW, '[&>button]:-mr-3')}>
          <RowContent icon={Globe} name={t('changeLanguage')} />
          <LocaleSwitcher />
        </li>
      </Rows>
      <Rows title={t('profilePage.more')}>
        {more.map((entry) => (
          <LinkRow key={entry.href} {...entry} />
        ))}
        <li>
          <button type="button" className={cn(ROW, PRESSABLE)} onClick={signOut}>
            <RowContent icon={LogOut} name={t('signOut')} />
          </button>
        </li>
      </Rows>
    </div>
  );
}
