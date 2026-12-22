'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { api } from '@/lib/api';
import type { ApiKeyScope } from '@/lib/api-key-scopes';
import { queryKeys } from '@/lib/hooks/query-keys';
import { applySessionToken } from '@/lib/hooks/use-session-token';

export interface PluginSetting {
  key: string;
  title: string;
  description: string | null;
  value: string;
  options: Array<{ value: string; title: string; hint: string | null; description: string | null }>;
}

export interface PluginKey {
  id: string;
  scopes: ApiKeyScope[];
  expires_at: string | null;
}

export interface Plugin {
  name: string;
  title: string;
  description: string | null;
  enabled: boolean;
  hooks: string[];
  events: string[];
  scopes: string[];
  keys: PluginKey[];
  // Empty when the plugin needs no key, null when whoever runs the server did not say.
  key_scopes: Array<{ scope: ApiKeyScope; without: string | null }> | null;
  status: 'ok' | 'unreachable' | 'error' | null;
  status_since: string | null;
  checked_at: string | null;
  last_called_at: string | null;
  settings_title: string | null;
  settings: PluginSetting[];
  off_note: string | null;
  failure_note: string | null;
}

export function usePlugins() {
  const { data: session, status } = useSession();
  return useQuery({
    queryKey: queryKeys.plugins,
    queryFn: () => {
      applySessionToken(session);
      return api.get<Plugin[]>('/plugins');
    },
    enabled: status !== 'loading',
  });
}

export function useCheckPlugins() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  return useMutation({
    mutationFn: () => {
      applySessionToken(session);
      return api.post<Plugin[]>('/plugins/check');
    },
    onSuccess: (plugins) => queryClient.setQueryData(queryKeys.plugins, plugins),
  });
}

export function useUpdatePlugin() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  return useMutation({
    mutationFn: ({
      name,
      ...change
    }: {
      name: string;
      enabled?: boolean;
      settings?: Record<string, string>;
    }) => {
      applySessionToken(session);
      return api.patch<Plugin>(`/plugins/${name}`, change);
    },
    onSuccess: (plugin) => {
      queryClient.setQueryData<Plugin[]>(queryKeys.plugins, (old) =>
        old?.map((p) => (p.name === plugin.name ? plugin : p))
      );
    },
  });
}

// The card with all API keys shows the same keys.
function useRefreshKeys() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.plugins }),
      queryClient.invalidateQueries({ queryKey: queryKeys.apiKeys }),
    ]);
}

export function useCreatePluginKey() {
  const refresh = useRefreshKeys();
  const { data: session } = useSession();
  return useMutation({
    mutationFn: ({
      name,
      ...key
    }: {
      name: string;
      scopes: ApiKeyScope[];
      expires_at: string | null;
    }) => {
      applySessionToken(session);
      return api.post<{ plugin: Plugin; token: string | null }>(`/plugins/${name}/key`, key);
    },
    onSettled: refresh,
  });
}

export function useUpdatePluginKey() {
  const refresh = useRefreshKeys();
  const { data: session } = useSession();
  return useMutation({
    mutationFn: ({ id, scopes }: { id: string; scopes: ApiKeyScope[] }) => {
      applySessionToken(session);
      return api.patch<PluginKey>(`/auth/api-keys/${id}`, { scopes });
    },
    onSuccess: refresh,
  });
}

export function useRevokePluginKey() {
  const refresh = useRefreshKeys();
  const { data: session } = useSession();
  return useMutation({
    mutationFn: (id: string) => {
      applySessionToken(session);
      return api.post<PluginKey>(`/auth/api-keys/${id}/revoke`);
    },
    onSuccess: refresh,
  });
}
