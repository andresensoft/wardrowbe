'use client';

import { useState } from 'react';
import { Check, ChevronDown, Loader2, Pause, Plug, AlertTriangle, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { PluginKey } from '@/components/settings/plugin-key';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  usePlugins,
  useCheckPlugins,
  useUpdatePlugin,
  type Plugin,
  type PluginSetting,
} from '@/lib/hooks/use-plugins';
import { cn } from '@/lib/utils';

function formatMoment(value: string, locale: string): string {
  const moment = new Date(value);
  const isToday = moment.toDateString() === new Date().toDateString();
  return moment.toLocaleString(locale, {
    ...(isToday ? {} : { day: 'numeric', month: 'short' }),
    hour: '2-digit',
    minute: '2-digit',
  });
}

// What the plugin's subscriptions and API keys add up to, as described in docs/plugins.md.
export function pluginAccess({
  hooks,
  events,
  scopes,
  quick_filters,
}: Pick<Plugin, 'hooks' | 'events' | 'scopes' | 'quick_filters'>) {
  const pick = (entries: Array<[boolean, string]>) =>
    entries.filter(([applies]) => applies).map(([, key]) => key);
  const readsItems = ['items:read', 'items:write'].some((scope) => scopes.includes(scope));
  const doesAiWork = hooks.includes('ai.complete');
  const readsPhotos = doesAiWork || scopes.includes('images:read');
  const readsOutfits = scopes.includes('outfits:read');

  return {
    may: pick([
      [doesAiWork, 'answerAi'],
      [quick_filters.length > 0, 'quickFilters'],
      [hooks.includes('outfit.prepare'), 'exclude'],
      [hooks.includes('outfit.prepare'), 'note'],
      [hooks.includes('outfit.check'), 'change'],
      [scopes.includes('items:write'), 'editItems'],
      [scopes.includes('images:process'), 'removeBackground'],
    ]),
    sees: pick([
      [hooks.length > 0 && !readsItems, 'itemBasics'],
      [readsItems, 'itemDetails'],
      [readsPhotos, 'photos'],
      [readsOutfits, 'outfits'],
      [hooks.length > 0, 'context'],
      [doesAiWork, 'measurements'],
      [events.includes('item.created'), 'itemAdded'],
      [events.includes('item.analyzed'), 'itemAnalyzed'],
      [events.includes('outfit.created'), 'outfitCreated'],
      [events.includes('outfit.accepted'), 'outfitAccepted'],
    ]),
    doesNotSee: pick([
      [!readsPhotos, 'photos'],
      [!readsOutfits, 'outfits'],
      [true, doesAiWork ? 'identity' : 'personal'],
    ]),
  };
}

function AccessList({ title, entries, denied }: { title: string; entries: string[]; denied?: boolean }) {
  const Icon = denied ? X : Check;
  if (entries.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="font-medium">{title}</p>
      <ul className="space-y-1">
        {entries.map((entry) => (
          <li key={entry} className={cn('flex gap-2', denied && 'text-muted-foreground')}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{entry}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PluginStatus({ plugin }: { plugin: Plugin }) {
  const t = useTranslations('settings');
  const locale = useLocale();
  const since = plugin.status_since ? formatMoment(plugin.status_since, locale) : '';

  if (!plugin.enabled) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t('plugins.statusOff')}
      </p>
    );
  }
  if (plugin.status === 'ok' || !plugin.has_service) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-green-700 dark:text-green-400">
        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t(plugin.has_service ? 'plugins.statusOk' : 'plugins.statusInApp')}
      </p>
    );
  }
  if (plugin.status === null) {
    return <p className="text-sm text-muted-foreground">{t('plugins.statusUnknown')}</p>;
  }
  return (
    <p className="flex items-center gap-2 text-sm font-medium text-orange-800 dark:text-orange-300">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      {plugin.status === 'unreachable'
        ? t('plugins.statusUnreachable', { time: since })
        : t('plugins.statusError', { time: since })}
    </p>
  );
}

function PluginSettingSelect({
  id,
  setting,
  disabled,
  onChange,
}: {
  id: string;
  setting: PluginSetting;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const chosen = setting.options.find((option) => option.value === setting.value);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="block">{setting.title}</Label>
      {setting.description && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {setting.description}
        </p>
      )}
      <Select value={setting.value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger
          id={id}
          className="h-11"
          aria-describedby={setting.description ? `${id}-hint` : undefined}
        >
          <SelectValue>
            {chosen?.title}
            {chosen?.hint && <span className="text-muted-foreground"> · {chosen.hint}</span>}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {setting.options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              textValue={option.title}
              className="items-start py-2 [&>span:first-child]:mt-[3px]"
            >
              {option.title}
              {option.description && (
                <span className="block text-xs text-muted-foreground">{option.description}</span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function PluginRow({ plugin }: { plugin: Plugin }) {
  const t = useTranslations('settings');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const update = useUpdatePlugin();
  const access = pluginAccess(plugin);
  const hasRules = plugin.hooks.some((hook) => hook.startsWith('outfit.'));
  const failing = plugin.enabled && (plugin.status === 'unreachable' || plugin.status === 'error');
  let note: string | null = null;
  if (!plugin.enabled) {
    const offKey = plugin.has_service ? 'plugins.offOther' : 'plugins.offQuickFilters';
    note = plugin.off_note ?? t(hasRules ? 'plugins.offRules' : offKey);
  } else if (failing) {
    note = plugin.failure_note ?? t(hasRules ? 'plugins.failRules' : 'plugins.failOther');
  }
  const titleId = `plugin-${plugin.name}`;
  const detailsId = `${titleId}-details`;

  return (
    <div className="rounded-lg border">
      <div className="space-y-2 p-4 pb-2">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p id={titleId} className="break-words font-medium">{plugin.title}</p>
            {plugin.description && (
              <p className="break-words text-sm text-muted-foreground">{plugin.description}</p>
            )}
          </div>
          <Switch
            checked={plugin.enabled}
            disabled={update.isPending}
            aria-labelledby={titleId}
            onCheckedChange={(enabled) =>
              update.mutate(
                { name: plugin.name, enabled },
                { onError: () => toast.error(t('plugins.switchError')) }
              )
            }
          />
        </div>
        <PluginStatus plugin={plugin} />
        {note && (
          <p
            className={cn(
              'rounded-md p-3 text-sm',
              failing ? 'bg-orange-500/10' : 'bg-muted'
            )}
          >
            {note}
          </p>
        )}
      </div>
      {plugin.enabled && plugin.settings.length > 0 && (
        <div className="space-y-4 px-4 pb-4 pt-2">
          {plugin.settings_title && (
            <p className="text-sm font-semibold">{plugin.settings_title}</p>
          )}
          {plugin.settings.map((setting) => (
            <PluginSettingSelect
              key={setting.key}
              id={`${titleId}-${setting.key}`}
              setting={setting}
              disabled={update.isPending}
              onChange={(value) =>
                update.mutate(
                  { name: plugin.name, settings: { [setting.key]: value } },
                  { onError: () => toast.error(t('plugins.settingError')) }
                )
              }
            />
          ))}
        </div>
      )}
      {plugin.has_service && <PluginKey plugin={plugin} />}
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-4 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-expanded={open}
        aria-controls={detailsId}
        onClick={() => setOpen(!open)}
      >
        {t('plugins.details')}
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div id={detailsId} className="space-y-3 px-4 pb-4 pt-1 text-sm">
          {access.may.length > 0 ? (
            <AccessList
              title={t('plugins.may')}
              entries={access.may.map((key) => t(`plugins.abilities.${key}`))}
            />
          ) : (
            <AccessList title={t('plugins.may')} entries={[t('plugins.mayNothing')]} />
          )}
          {!plugin.has_service && <p className="text-muted-foreground">{t('plugins.inAppHint')}</p>}
          <AccessList
            title={t('plugins.sees')}
            entries={access.sees.map((key) => t(`plugins.data.${key}`))}
          />
          <AccessList
            title={t('plugins.doesNotSee')}
            entries={plugin.has_service ? access.doesNotSee.map((key) => t(`plugins.data.${key}`)) : []}
            denied
          />
          {plugin.last_called_at && (
            <p className="text-xs text-muted-foreground">
              {t('plugins.lastCalled', { time: formatMoment(plugin.last_called_at, locale) })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function PluginsCard() {
  const t = useTranslations('settings');
  const locale = useLocale();
  const { data: plugins, isError } = usePlugins();
  const check = useCheckPlugins();

  const active = plugins?.filter((p) => p.enabled && (p.status === 'ok' || !p.has_service)).length ?? 0;
  const lastCheck = plugins
    ?.filter((p) => p.enabled && p.checked_at)
    .map((p) => p.checked_at as string)
    .sort()
    .at(0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Plug className="h-5 w-5" />
          {t('plugins.title')}
        </CardTitle>
        <CardDescription>{t('plugins.description')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {plugins === undefined ? (
          isError ? (
            <p className="text-sm text-destructive">{t('plugins.loadError')}</p>
          ) : (
            <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin" /></div>
          )
        ) : plugins.length === 0 ? (
          <div className="rounded-lg border border-dashed p-6 text-center">
            <Plug className="mx-auto mb-2 h-7 w-7 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">{t('plugins.none')}</p>
            <p className="text-sm text-muted-foreground">{t('plugins.noneHint')}</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0" aria-live="polite">
                <p className="text-sm font-medium">
                  {t('plugins.activeCount', { active, total: plugins.length })}
                </p>
                {lastCheck && (
                  <p className="text-xs text-muted-foreground">
                    {t('plugins.checkedAt', { time: formatMoment(lastCheck, locale) })}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={check.isPending}
                onClick={() =>
                  check.mutate(undefined, { onError: () => toast.error(t('plugins.checkError')) })
                }
              >
                {check.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('plugins.check')}
              </Button>
            </div>
            {plugins.map((plugin) => (
              <PluginRow key={plugin.name} plugin={plugin} />
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}
