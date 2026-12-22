'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { api } from '@/lib/api';
import { queryKeys } from '@/lib/hooks/query-keys';
import { applySessionToken } from '@/lib/hooks/use-session-token';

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

export function useSwitchPlugin() {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  return useMutation({
    mutationFn: ({ name, enabled }: { name: string; enabled: boolean }) => {
      applySessionToken(session);
      return api.patch<Plugin>(`/plugins/${name}`, { enabled });
    },
    onSuccess: (plugin) => {
      queryClient.setQueryData<Plugin[]>(queryKeys.plugins, (old) =>
        old?.map((p) => (p.name === plugin.name ? plugin : p))
      );
    },
  });
}
