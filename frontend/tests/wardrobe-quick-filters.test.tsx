import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WardrobePage from '@/app/dashboard/wardrobe/page'
import { api } from '@/lib/api'

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), replace: vi.fn() }))

vi.unmock('next-intl')
vi.mock('next/navigation', () => {
  const router = { push: vi.fn(), replace: nav.replace, prefetch: vi.fn(), back: vi.fn() }
  return {
    useRouter: () => router,
    usePathname: () => '/dashboard/wardrobe',
    useSearchParams: () => nav.params,
  }
})
vi.mock('@/lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
  setAccessToken: vi.fn(),
}))

const all = Object.fromEntries(
  ['wardrobe', 'constants', 'common', 'nav'].map((ns) => [
    ns,
    JSON.parse(readFileSync(resolve(__dirname, '..', 'messages', 'en', `${ns}.json`), 'utf8')),
  ])
)

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  client.setQueryData(['user-profile'], { timezone: 'UTC' })
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={all} onError={() => {}}>
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  )
}

const BASICS = {
  id: 'quick.basics', title: 'Basics', types: ['top', 't-shirt'],
  name_contains: 'basic', name_excludes: null, count: 2,
}
const SWEATERS = {
  id: 'quick.sweaters', title: 'Sweaters', types: ['sweater', 'cardigan'],
  name_contains: null, name_excludes: null, count: 3,
}
const SHOES = { ...SWEATERS, id: 'quick.shoes', title: 'Shoes', types: ['boots'], count: 0 }

type Params = Record<string, string>
const itemCalls = () =>
  vi.mocked(api.get).mock.calls
    .filter(([path]) => path === '/items')
    .map(([, options]) => (options as { params: Params }).params)

function serve(quickFilters: () => Promise<unknown>) {
  vi.mocked(api.get).mockImplementation(async (path, options) => {
    if (path === '/plugins/quick-filters') return quickFilters()
    if (path === '/items/types') {
      return (options as { params: Params }).params.types
        ? [{ type: 'cardigan', count: 1 }, { type: 'sweater', count: 2 }]
        : [{ type: 'jeans', count: 4 }, { type: 'sweater', count: 2 }]
    }
    if (path === '/items') {
      const total = (options as { params: Params }).params.types ? 3 : 9
      const item = { id: 'i1', name: 'Blue one', type: 'sweater', status: 'ready', tags: {}, colors: [] }
      return { items: [item], total, page: 1, page_size: 20, has_more: false }
    }
    return {}
  })
}

beforeEach(() => {
  nav.params = new URLSearchParams()
  nav.replace.mockReset()
  vi.mocked(api.get).mockReset()
})

describe('quick filters in the wardrobe', () => {
  it('offers the buttons that find something, one at a time, and a second tap turns one off', async () => {
    serve(async () => [BASICS, SWEATERS, SHOES])
    render(<WardrobePage />, { wrapper })

    const row = await screen.findByRole('group', { name: 'Quick filters' })
    expect(within(row).getAllByRole('button').map((b) => b.textContent)).toEqual(['Basics', 'Sweaters'])

    fireEvent.click(within(row).getByRole('button', { name: 'Basics' }))
    await waitFor(() =>
      expect(itemCalls().at(-1)).toMatchObject({ types: 'top,t-shirt', name_contains: 'basic' })
    )

    fireEvent.click(within(row).getByRole('button', { name: 'Sweaters' }))
    await screen.findByText('3 items in “Sweaters”')
    expect(itemCalls().at(-1)).toMatchObject({ types: 'sweater,cardigan', page_size: '100' })
    expect(itemCalls().at(-1)).not.toHaveProperty('name_contains')
    expect(within(row).getByRole('button', { name: 'Basics' })).toHaveAttribute('aria-pressed', 'false')
    expect(nav.replace).toHaveBeenLastCalledWith('/dashboard/wardrobe?quick=quick.sweaters', { scroll: false })

    fireEvent.click(within(row).getByRole('button', { name: 'Sweaters' }))
    await screen.findByText('9 items in your wardrobe')
    expect(itemCalls()[0]).toMatchObject({ page_size: '20' })
  })

  it('opens the other filters in a window that knows the chosen button', async () => {
    serve(async () => [SWEATERS])
    render(<WardrobePage />, { wrapper })

    fireEvent.click(await screen.findByRole('button', { name: 'Sweaters' }))
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))

    const dialog = await screen.findByRole('dialog', { name: 'More filters' })
    const types = await within(dialog).findByRole('group', { name: 'Type in “Sweaters”' })
    fireEvent.click(within(types).getByRole('button', { name: /Cardigan/ }))
    fireEvent.click(within(dialog).getByRole('switch', { name: 'Favorites only' }))
    await waitFor(() =>
      expect(itemCalls().at(-1)).toMatchObject({
        types: 'sweater,cardigan', type: 'cardigan', favorite: 'true',
      })
    )

    fireEvent.click(await within(dialog).findByRole('button', { name: 'Show 3 items' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filters, 2 active' })).toHaveFocus())
  })

  it('does not list everything while the button in the address is still unknown', async () => {
    nav.params = new URLSearchParams('quick=quick.sweaters')
    let answer: (value: unknown) => void = () => {}
    serve(() => new Promise((done) => { answer = done }))
    render(<WardrobePage />, { wrapper })

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/plugins/quick-filters'))
    expect(itemCalls()).toEqual([])
    answer([SWEATERS])
    await screen.findByText('3 items in “Sweaters”')
    expect(itemCalls().every((params) => params.types === 'sweater,cardigan')).toBe(true)
  })

  it.each([
    ['is switched off', async () => []],
    ['cannot be asked', async () => { throw new Error('down') }],
  ])('goes back to the usual filters when the plugin %s', async (_, quickFilters) => {
    nav.params = new URLSearchParams('quick=quick.sweaters')
    serve(quickFilters)
    render(<WardrobePage />, { wrapper })

    await screen.findByText('9 items in your wardrobe')
    expect(screen.queryByRole('group', { name: 'Quick filters' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Needs wash' })).toBeInTheDocument()
  })

  it('goes to the last page when the address names one that does not exist', async () => {
    nav.params = new URLSearchParams('page=9')
    vi.mocked(api.get).mockImplementation(async (path, options) => {
      if (path !== '/items') return path === '/items/types' || path === '/plugins/quick-filters' ? [] : {}
      const page = Number((options as { params: Params }).params.page)
      const item = { id: 'i1', name: 'Blue one', type: 'sweater', status: 'ready', tags: {}, colors: [] }
      return { items: page <= 5 ? [item] : [], total: 87, page, page_size: 20, has_more: page < 5 }
    })
    render(<WardrobePage />, { wrapper })

    await screen.findAllByText('Blue one')
    expect(itemCalls().map((params) => params.page)).toEqual(['9', '5'])
    expect(nav.replace).toHaveBeenLastCalledWith('/dashboard/wardrobe?page=5', { scroll: false })
  })
})
