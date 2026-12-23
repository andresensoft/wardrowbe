import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';

/** A page that the settings lead to, with the way back above its title. */
export function SettingsSubPage({
  title,
  description,
  parent,
  children,
}: {
  title: string;
  description: string;
  /** The page it belongs to, if that is not the settings themselves. */
  parent?: { href: string; title: string };
  children: React.ReactNode;
}) {
  const t = useTranslations('settings');
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href={parent?.href ?? '/dashboard/settings'}
          className="-ml-1 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {parent?.title ?? t('title')}
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}
