import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TodayLookCard } from '@/components/today-look-card'

const useOutfits = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hooks/use-outfits', () => ({ useOutfits }))
vi.mock('@/lib/hooks/use-user', () => ({ useUserToday: () => () => '2026-10-05' }))
vi.mock('@/lib/hooks/use-features', () => ({ useAiUiEnabled: () => true }))

const outfit = (values: Record<string, unknown>) => ({
  id: 'o1',
  status: 'pending',
  source: 'on_demand',
  cloned_from_outfit_id: null,
  name: null,
  reasoning: 'Cosy layers',
  items: [{ id: 'i1', type: 'shirt', name: 'Blue shirt' }],
  ...values,
})

const show = (...outfits: unknown[]) => {
  useOutfits.mockReturnValue({ data: { outfits } })
  return render(<TodayLookCard />)
}

describe('TodayLookCard', () => {
  beforeEach(() => useOutfits.mockReset())

  it('shows the look chosen for today with links to its items', () => {
    show(outfit({ id: 'o0' }), outfit({ id: 'o2', status: 'accepted' }))

    expect(useOutfits.mock.calls[0][0]).toEqual({ date_from: '2026-10-05', date_to: '2026-10-05' })
    expect(screen.getByText('Cosy layers')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Blue shirt/ })).toHaveAttribute(
      'href',
      '/dashboard/wardrobe?item=i1',
    )
    expect(screen.getByRole('link', { name: 'view' })).toHaveAttribute(
      'href',
      '/dashboard/outfits/o2',
    )
  })

  it('shows a saved look that is worn today', () => {
    show(outfit({ source: 'manual', cloned_from_outfit_id: 't1', name: 'Friday look' }))
    expect(screen.getByText('Friday look')).toBeInTheDocument()
  })

  it.each([
    ['nothing', []],
    ['only open or skipped suggestions', [outfit({}), outfit({ status: 'skipped' })]],
  ])('stays away with %s', (_, outfits) => {
    expect(show(...outfits).container).toBeEmptyDOMElement()
  })
})
