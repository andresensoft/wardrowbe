import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import React from 'react'
import { toast } from 'sonner'
import { PluginsCard, pluginAccess } from '@/components/settings/plugins-card'
import type { Plugin } from '@/lib/hooks/use-plugins'

function response(data: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data } as Response
}

function plugin(overrides: Partial<Plugin> = {}): Plugin {
  return {
    name: 'rules',
    title: 'Outfit rules',
    description: null,
    enabled: true,
    hooks: ['outfit.prepare', 'outfit.check'],
    events: [],
    scopes: [],
    status: 'ok',
    status_since: '2026-09-17T08:00:00Z',
    checked_at: '2026-09-17T08:00:00Z',
    last_called_at: null,
    ...overrides,
  }
}

function show(...answers: Response[]) {
  for (const answer of answers) vi.mocked(global.fetch).mockResolvedValueOnce(answer)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <PluginsCard />
    </QueryClientProvider>
  )
}

describe('PluginsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(global.fetch).mockReset()
  })

  it('explains the empty state', async () => {
    show(response([]))
    expect(await screen.findByText('plugins.none')).toBeInTheDocument()
    expect(screen.queryByText('plugins.check')).not.toBeInTheDocument()
  })

  it('says when plugins cannot be loaded', async () => {
    show(response({ detail: 'x' }, 500))
    expect(await screen.findByText('plugins.loadError')).toBeInTheDocument()
  })

  it('switches a plugin off', async () => {
    show(response([plugin()]), response(plugin({ enabled: false })))
    fireEvent.click(await screen.findByRole('switch', { name: 'Outfit rules' }))
    expect(await screen.findByText('plugins.statusOff')).toBeInTheDocument()
    expect(screen.getByText('plugins.offRules')).toBeInTheDocument()
    const [url, init] = vi.mocked(global.fetch).mock.calls[1]
    expect(url).toBe('/api/v1/plugins/rules')
    expect(init?.method).toBe('PATCH')
    expect(JSON.parse(String(init?.body))).toEqual({ enabled: false })
  })

  it('leaves the switch as it was when switching fails', async () => {
    const toastError = vi.spyOn(toast, 'error').mockImplementation(() => '')
    show(response([plugin()]), response({ detail: 'x' }, 500))
    const control = await screen.findByRole('switch')
    fireEvent.click(control)
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('plugins.switchError'))
    expect(control).toBeChecked()
  })

  it('checks again on request and shows an outage', async () => {
    show(response([plugin()]), response([plugin({ status: 'unreachable' })]))
    fireEvent.click(await screen.findByText('plugins.check'))
    expect(await screen.findByText('plugins.statusUnreachable')).toBeInTheDocument()
    expect(screen.getByText('plugins.failRules')).toBeInTheDocument()
  })
})

describe('pluginAccess', () => {
  it('lists what outfit rules involve', () => {
    expect(pluginAccess(plugin())).toEqual({
      may: ['exclude', 'note', 'change'],
      sees: ['itemBasics', 'context'],
      doesNotSee: ['photos', 'outfits', 'personal'],
    })
  })

  it('adds what the API keys allow', () => {
    const access = pluginAccess({
      hooks: [],
      events: ['item.created'],
      scopes: ['items:write', 'images:read', 'images:process'],
    })
    expect(access).toEqual({
      may: ['editItems', 'removeBackground'],
      sees: ['itemDetails', 'photos', 'itemAdded'],
      doesNotSee: ['outfits', 'personal'],
    })
  })
})
