'use client';

import { useState } from 'react';
import { AlertTriangle, Check, Copy, KeyRound, Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { SCOPE_OPTIONS, type ApiKeyScope } from '@/lib/api-key-scopes';
import {
  useCreatePluginKey,
  useRevokePluginKey,
  useUpdatePluginKey,
  type Plugin,
  type PluginKey as Key,
} from '@/lib/hooks/use-plugins';
import { cn, formatDate } from '@/lib/utils';

const VALIDITIES = [
  { days: null, messageKey: 'forever' },
  { days: 365, messageKey: 'oneYear' },
  { days: 90, messageKey: 'ninetyDays' },
] as const;

function inDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function KeyDialog({
  plugin,
  editing,
  onClose,
}: {
  plugin: Plugin;
  editing: Key | null;
  onClose: () => void;
}) {
  const t = useTranslations('settings');
  const suggested = plugin.key_scopes ?? [];
  const [scopes, setScopes] = useState<ApiKeyScope[]>(
    editing ? editing.scopes : suggested.map(({ scope }) => scope)
  );
  const [days, setDays] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const create = useCreatePluginKey();
  const update = useUpdatePluginKey();
  const isPending = create.isPending || update.isPending;

  const submit = () => {
    if (editing) {
      update.mutate(
        { id: editing.id, scopes },
        { onSuccess: onClose, onError: () => toast.error(t('plugins.key.updateError')) }
      );
      return;
    }
    create.mutate(
      { name: plugin.name, scopes, expires_at: days === null ? null : inDays(days) },
      {
        onSuccess: (created) => {
          if (created.token) {
            setToken(created.token);
          } else {
            toast.success(t('plugins.key.handedOver'));
            onClose();
          }
        },
        onError: () => toast.error(t('apiKeys.createError')),
      }
    );
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('apiKeys.copied'));
    } catch {
      toast.error(t('apiKeys.copyFailed'));
    }
  };

  if (token) {
    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        {/* The key is gone once this closes, so a tap beside it must not close it. */}
        <DialogContent onInteractOutside={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{t('plugins.key.manualTitle')}</DialogTitle>
            <DialogDescription>{t('plugins.key.manualHint')}</DialogDescription>
          </DialogHeader>
          <code className="block break-all rounded bg-muted p-3 text-sm">{token}</code>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => void copy(token)}>
              <Copy className="mr-2 h-4 w-4" />
              {t('apiKeys.copy')}
            </Button>
            <Button onClick={onClose}>{t('apiKeys.done')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {editing ? t('plugins.key.editTitle') : t('plugins.key.createTitle', { plugin: plugin.title })}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? t('plugins.key.editHint')
              : suggested.length > 0
                ? t('plugins.key.createHint')
                : t('apiKeys.scopesLabel')}
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y">
          {SCOPE_OPTIONS.map(({ value, messageKey }) => {
            const suggestion = suggested.find(({ scope }) => scope === value);
            const on = scopes.includes(value);
            const id = `plugin-key-${value.replace(':', '-')}`;
            const isMissing = Boolean(suggestion) && !on;
            const isExtra = suggested.length > 0 && !suggestion && on;
            return (
              <li key={value} className="py-2.5 text-sm">
                <div className="flex min-h-6 items-center justify-between gap-4">
                  <label htmlFor={id}>{t(`apiKeys.scopes.${messageKey}`)}</label>
                  <Switch
                    id={id}
                    checked={on}
                    onCheckedChange={(checked) =>
                      setScopes((current) =>
                        checked ? [...current, value] : current.filter((scope) => scope !== value)
                      )
                    }
                  />
                </div>
                {value === 'ai:use' && (
                  <p className="text-xs text-muted-foreground">{t('plugins.key.costs')}</p>
                )}
                {(isMissing || isExtra) && (
                  <p
                    className={cn(
                      'mt-0.5 text-xs',
                      isMissing ? 'text-orange-800 dark:text-orange-300' : 'text-muted-foreground'
                    )}
                  >
                    {isExtra
                      ? t('plugins.key.notUsed')
                      : (suggestion?.without ?? t('plugins.key.withoutGeneric'))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {!editing && (
          <div className="space-y-2">
            <p id="plugin-key-validity" className="text-sm font-medium">
              {t('plugins.key.validity')}
            </p>
            <div
              role="group"
              aria-labelledby="plugin-key-validity"
              className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
            >
              {VALIDITIES.map((validity) => (
                <button
                  key={validity.messageKey}
                  type="button"
                  aria-pressed={days === validity.days}
                  onClick={() => setDays(validity.days)}
                  className={cn(
                    'min-h-10 rounded-md px-1 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    days === validity.days && 'bg-background font-medium shadow-sm'
                  )}
                >
                  {t(`plugins.key.${validity.messageKey}`)}
                </button>
              ))}
            </div>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {t('apiKeys.cancel')}
          </Button>
          <Button onClick={submit} disabled={isPending || scopes.length === 0}>
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? t('plugins.key.save') : t('apiKeys.createKey')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PluginKey({ plugin }: { plugin: Plugin }) {
  const t = useTranslations('settings');
  const locale = useLocale();
  // The key being changed, or 'new'.
  const [dialog, setDialog] = useState<Key | 'new' | null>(null);
  const revoke = useRevokePluginKey();
  const needsKey = plugin.key_scopes === null ? null : plugin.key_scopes.length > 0;

  return (
    <div className="space-y-3 border-y px-4 py-3 text-sm">
      {plugin.keys.map((key) => (
        <div key={key.id} className="space-y-2">
          <div className="flex gap-2">
            <KeyRound className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-medium">
                {plugin.enabled ? t('plugins.key.active') : t('plugins.key.paused')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('plugins.key.rights', { count: key.scopes.length })}
                {' · '}
                {key.expires_at
                  ? t('plugins.key.expires', {
                      date: formatDate(new Date(key.expires_at), locale, { dateStyle: 'medium' }),
                    })
                  : t('plugins.key.neverExpires')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog(key)}>
              {t('plugins.key.edit')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={revoke.isPending}
              onClick={() => {
                if (window.confirm(t('apiKeys.revokeConfirm', { name: plugin.title }))) {
                  revoke.mutate(key.id, { onError: () => toast.error(t('apiKeys.revokeError')) });
                }
              }}
            >
              {t('plugins.key.block')}
            </Button>
          </div>
        </div>
      ))}
      {plugin.keys.length === 0 && needsKey === false && (
        <div className="flex gap-2">
          <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">{t('plugins.key.notNeeded')}</p>
            <p className="text-xs text-muted-foreground">{t('plugins.key.notNeededHint')}</p>
          </div>
        </div>
      )}
      {plugin.keys.length === 0 && needsKey !== false && (
        <>
          {needsKey ? (
            <div className="flex gap-2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-orange-800 dark:text-orange-300"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-orange-800 dark:text-orange-300">
                  {t('plugins.key.missing')}
                </p>
                <p className="text-xs text-muted-foreground">{t('plugins.key.missingHint')}</p>
              </div>
            </div>
          ) : (
            <p className="text-muted-foreground">{t('plugins.noKey')}</p>
          )}
          <Button
            variant={needsKey ? 'default' : 'outline'}
            size="sm"
            disabled={!plugin.enabled}
            onClick={() => setDialog('new')}
          >
            {t('apiKeys.createKey')}
          </Button>
        </>
      )}
      {dialog && (
        <KeyDialog
          plugin={plugin}
          editing={dialog === 'new' ? null : dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
