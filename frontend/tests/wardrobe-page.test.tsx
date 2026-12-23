import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WardrobePage from '@/app/dashboard/wardrobe/page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const listed = vi.hoisted(() => ({
  items: [] as Array<Record<string, unknown>>,
  closet: 'cards',
  pageSizes: [] as number[],
}))

vi.mock('@/lib/hooks/use-items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hooks/use-items')>()
  const query = { data: undefined, isLoading: false, error: null }
  const mutation = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }
  return {
    ...actual,
    useItems: (_filters: unknown, _page: number, pageSize: number) => {
      listed.pageSizes.push(pageSize)
      return { ...query, data: { items: listed.items, total: listed.items.length } }
    },
    useItem: () => query,
    useItemTypes: () => query,
    useTaggingProgress: () => query,
    usePhotoJobRefresh: () => undefined,
    useReanalyzeItem: () => mutation,
    useCancelAnalysis: () => mutation,
    useBulkDeleteItems: () => mutation,
    useBulkReanalyzeItems: () => mutation,
    useBulkCancelAnalysis: () => mutation,
    useBulkRotateItems: () => mutation,
    useBulkRemoveBackgroundItems: () => mutation,
    useRemoveBackground: () => mutation,
  }
})

vi.mock('@/lib/hooks/use-plugins', () => ({
  useQuickFilters: () => ({ data: [], isPending: false }),
  useRecountQuickFilters: () => undefined,
}))
vi.mock('@/lib/hooks/use-user', () => ({ useUserTimezone: () => 'UTC' }))
vi.mock('@/lib/hooks/use-layout', () => ({
  useLayout: () => ({ home: 'cards', closet: listed.closet, navigation: 'tabs' }),
}))
vi.mock('@/lib/hooks/use-features', () => ({ useAiUiEnabled: () => true }))
vi.mock('@/lib/hooks/use-preferences', () => ({ usePreferences: () => ({ data: undefined }) }))

vi.mock('@/lib/hooks/use-translated-constants', () => ({
  useClothingTypes: () => [],
  useClothingColors: () => [],
  useSubtypeLabel: () => (value: string) => value,
  useTypeLabel: () => (value: string) => value,
}))

vi.mock('@/components/add-item-dialog', () => ({ AddItemDialog: () => null }))
vi.mock('@/components/analysis-queue-panel', () => ({ AnalysisQueuePanel: () => null }))
vi.mock('@/components/item-detail-dialog', () => ({
  ItemDetailDialog: ({ item }: { item: { name: string } | null }) => (item ? <p>detail of {item.name}</p> : null),
}))
vi.mock('@/components/bulk-action-toolbar', () => ({ BulkActionToolbar: () => null }))
vi.mock('@/components/export-dialog', () => ({ ExportDialog: () => null }))

describe('WardrobePage add buttons', () => {
  it('names both the phone and desktop add buttons', () => {
    render(<WardrobePage />)

    expect(screen.getAllByRole('button', { name: 'actions.addItem' })).toHaveLength(2)
  })
})

describe('WardrobePage item card', () => {
  afterEach(() => {
    listed.items = []
  })

  it('shows the whole photo instead of cropping a tall garment', () => {
    listed.items = [
      {
        id: 'i1',
        type: 'dress',
        name: 'Maxi dress',
        status: 'ready',
        processing_kind: null,
        favorite: false,
        needs_wash: false,
        primary_color: 'red',
        colors: ['red'],
        tags: {},
        wear_count: 0,
        last_worn_at: null,
        thumbnail_url: '/dress-thumb.jpg',
        image_url: '/dress.jpg',
        updated_at: '2026-12-01T00:00:00Z',
      },
    ]
    render(<WardrobePage />)

    const photo = screen.getByAltText('Maxi dress')
    expect(photo).toHaveClass('object-contain')
    expect(photo).not.toHaveClass('object-cover')
  })
})

describe('WardrobePage closet views', () => {
  const garment = (id: string, type: string, extra = {}) => ({
    id,
    type,
    name: `My ${type}`,
    status: 'ready',
    processing_kind: null,
    favorite: false,
    needs_wash: false,
    colors: [],
    tags: {},
    wear_count: 3,
    last_worn_at: null,
    thumbnail_url: `/${id}.jpg`,
    updated_at: '2026-12-01T00:00:00Z',
    ...extra,
  })

  afterEach(() => {
    listed.items = []
    listed.closet = 'cards'
    listed.pageSizes = []
  })

  it.each(['cards', 'large', 'rail', 'grid', 'list'])('%s shows, opens and selects every item', (view) => {
    listed.closet = view
    listed.items = [garment('a', 'coat'), garment('b', 'jeans'), garment('c', 'boots')]
    render(<WardrobePage />)

    for (const { name } of listed.items) expect(screen.getByAltText(name as string)).toBeInTheDocument()

    const [checkbox] = screen.getAllByRole('checkbox')
    fireEvent.click(checkbox)
    expect(checkbox).toBeChecked()
    expect(screen.queryByText(/^detail of/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByText('My jeans'))
    expect(screen.getByText('detail of My jeans')).toBeInTheDocument()
  })

  it.each(['cards', 'large', 'rail', 'grid', 'list'])('%s offers a retry for a failed item', (view) => {
    listed.closet = view
    listed.items = [garment('a', 'coat', { status: 'error' })]
    render(<WardrobePage />)

    expect(screen.getByRole('button', { name: 'retry' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ai.dismiss' })).toBeInTheDocument()
  })

  it('hangs each kind of garment on its own rail and loads enough to fill them', () => {
    listed.closet = 'rail'
    listed.items = [garment('a', 'coat'), garment('b', 'jeans'), garment('c', 'jacket')]
    render(<WardrobePage />)

    expect(within(screen.getByRole('region', { name: 'outerwear' })).getAllByRole('img')).toHaveLength(2)
    expect(within(screen.getByRole('region', { name: 'bottoms' })).getAllByRole('img')).toHaveLength(1)
    expect(screen.queryByRole('region', { name: 'shoes' })).not.toBeInTheDocument()
    expect(listed.pageSizes.at(-1)).toBe(100)
  })
})
