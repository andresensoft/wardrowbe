'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/hooks/query-keys';
import { applySessionToken } from '@/lib/hooks/use-session-token';

export interface PluginSetting {
  key: string;
  title: string;
  description: string | null;
  value: string;
  options: Array<{ value: string; title: string; hint: string | null; description: string | null }>;
}

export interface Plugin {
  name: string;
  title: string;
  description: string | null;
  enabled: boolean;
  hooks: string[];
  events: string[];
  scopes: string[];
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
