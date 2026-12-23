import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
    has_service: true,
    hooks: ['outfit.prepare', 'outfit.check'],
    events: [],
    quick_filters: [],
    scopes: [],
    keys: [],
    key_scopes: [],
    status: 'ok',
    status_since: '2026-09-17T08:00:00Z',
    checked_at: '2026-09-17T08:00:00Z',
    last_called_at: null,
    settings_title: null,
    settings: [],
    off_note: null,
    failure_note: null,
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

  it('shows a plugin without a service as running in the app, with nothing to reach or to share', async () => {
    show(
      response([
        plugin({ name: 'buttons', has_service: false, hooks: [], quick_filters: ['Tops'], status: null }),
      ])
    )
    expect(await screen.findByText('plugins.statusInApp')).toBeInTheDocument()
    expect(screen.queryByText('plugins.key.notNeeded')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'plugins.details' }))
    expect(screen.getByText('plugins.abilities.quickFilters')).toBeInTheDocument()
    expect(screen.getByText('plugins.inAppHint')).toBeInTheDocument()
    expect(screen.queryByText('plugins.doesNotSee')).not.toBeInTheDocument()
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

describe('plugin settings', () => {
  const options = [
    { value: 'small', title: 'Small', hint: 'cheapest', description: 'Fast' },
    { value: 'large', title: 'Large', hint: null, description: null },
  ]
  const ai = (overrides: Partial<Plugin> = {}) =>
    plugin({
      name: 'ai',
      hooks: ['ai.complete'],
      settings_title: 'Which AI?',
      settings: [{ key: 'photos', title: 'Photos', description: 'Colors', value: 'small', options }],
      off_note: 'The other AI does the work.',
      failure_note: 'The other AI steps in.',
      ...overrides,
    })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(global.fetch).mockReset()
    // jsdom has none, and the open list scrolls to the chosen option
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('shows what is chosen and saves another choice', async () => {
    const saved = ai()
    saved.settings[0] = { ...saved.settings[0], value: 'large' }
    show(response([ai()]), response(saved))
    const control = await screen.findByRole('combobox', { name: 'Photos' })
    expect(control).toHaveTextContent('Small · cheapest')
    expect(control).toHaveAccessibleDescription('Colors')

    fireEvent.keyDown(control, { key: 'Enter' })
    fireEvent.keyDown(await screen.findByRole('option', { name: 'Large' }), { key: 'Enter' })
    await waitFor(() => expect(control).toHaveTextContent('Large'))
    const [url, init] = vi.mocked(global.fetch).mock.calls[1]
    expect(url).toBe('/api/v1/plugins/ai')
    expect(JSON.parse(String(init?.body))).toEqual({ settings: { photos: 'large' } })
  })

  it('says who does the work when the plugin does not', async () => {
    show(response([ai({ status: 'error' })]), response(ai({ enabled: false })))
    expect(await screen.findByText('The other AI steps in.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch'))
    expect(await screen.findByText('The other AI does the work.')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
})

describe('plugin key', () => {
  const key = { id: 'k1', scopes: ['items:read' as const], expires_at: null }
  const helper = plugin({
    name: 'helper',
    title: 'Helper',
    hooks: [],
    key_scopes: [
      { scope: 'items:read', without: 'Finds nothing.' },
      { scope: 'items:write', without: null },
    ],
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(global.fetch).mockReset()
  })

  function sent(method: string) {
    const call = vi.mocked(global.fetch).mock.calls.find(([, init]) => init?.method === method)
    return { url: call?.[0], body: JSON.parse(String(call?.[1]?.body ?? 'null')) }
  }

  it('offers no key to a plugin that needs none', async () => {
    show(response([plugin()]))
    expect(await screen.findByText('plugins.key.notNeeded')).toBeInTheDocument()
    expect(screen.queryByText('apiKeys.createKey')).not.toBeInTheDocument()
  })

  it('creates a key with the preset permissions, changed by the person', async () => {
    const toastSuccess = vi.spyOn(toast, 'success').mockImplementation(() => '')
    const withKey = { ...helper, keys: [key] }
    show(response([helper]), response({ plugin: withKey, token: null }, 201), response([withKey]))

    fireEvent.click(await screen.findByText('apiKeys.createKey'))
    expect(screen.getByLabelText('apiKeys.scopes.itemsRead')).toBeChecked()
    expect(screen.getByLabelText('apiKeys.scopes.outfitsRead')).not.toBeChecked()
    fireEvent.click(screen.getByLabelText('apiKeys.scopes.itemsWrite'))
    expect(screen.getByText('plugins.key.withoutGeneric')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('apiKeys.scopes.outfitsRead'))
    expect(screen.getByText('plugins.key.notUsed')).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('dialog')).getByText('apiKeys.createKey'))

    expect(await screen.findByText('plugins.key.active')).toBeInTheDocument()
    expect(toastSuccess).toHaveBeenCalledWith('plugins.key.handedOver')
    expect(sent('POST')).toEqual({
      url: '/api/v1/plugins/helper/key',
      body: { scopes: ['items:read', 'outfits:read'], expires_at: null },
    })
  })

  it('shows the key once when the plugin did not take it', async () => {
    show(
      response([helper]),
      response({ plugin: helper, token: 'wrb_secret' }, 201),
      response([{ ...helper, keys: [key] }])
    )
    fireEvent.click(await screen.findByText('apiKeys.createKey'))
    fireEvent.click(within(screen.getByRole('dialog')).getByText('apiKeys.createKey'))
    expect(await screen.findByText('wrb_secret')).toBeInTheDocument()
    fireEvent.click(screen.getByText('apiKeys.done'))
    expect(screen.queryByText('wrb_secret')).not.toBeInTheDocument()
  })

  it('changes the permissions of the same key', async () => {
    show(response([{ ...helper, keys: [key] }]), response(key), response([helper]))
    fireEvent.click(await screen.findByText('plugins.key.edit'))
    fireEvent.click(screen.getByLabelText('apiKeys.scopes.itemsWrite'))
    fireEvent.click(screen.getByText('plugins.key.save'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent('PATCH')).toEqual({
      url: '/api/v1/auth/api-keys/k1',
      body: { scopes: ['items:read', 'items:write'] },
    })
  })

  it('cannot save a key without permissions', async () => {
    show(response([{ ...helper, keys: [key] }]))
    fireEvent.click(await screen.findByText('plugins.key.edit'))
    fireEvent.click(screen.getByLabelText('apiKeys.scopes.itemsRead'))
    expect(screen.getByText('plugins.key.save').closest('button')).toBeDisabled()
  })
})

describe('pluginAccess', () => {
  it('says that an AI plugin sees photos and measurements', () => {
    expect(pluginAccess(plugin({ hooks: ['ai.complete'] }))).toEqual({
      may: ['answerAi'],
      sees: ['itemBasics', 'photos', 'context', 'measurements'],
      doesNotSee: ['outfits', 'identity'],
    })
  })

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
      quick_filters: [],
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
