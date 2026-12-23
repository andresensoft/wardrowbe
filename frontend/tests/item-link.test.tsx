import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemDialogProvider, ItemLink } from '@/lib/item-dialog-context'

const item = vi.hoisted(() => ({ data: { id: 'i1' } as unknown, error: null as Error | null }))
const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))
vi.mock('@/lib/hooks/use-items', () => ({ useItem: () => item }))
vi.mock('@/components/item-detail-dialog', () => ({
  ItemDetailDialog: ({ item, onOpenChange }: any) => (
    <button onClick={() => onOpenChange(false)}>dialog {item?.id}</button>
  ),
}))

const link = () => screen.getByRole('link', { name: 'Shirt' })
const click = (init = {}) => {
  const event = createEvent.click(link(), init)
  // jsdom cannot navigate, so the default is stopped after React has seen the event.
  let handled = false
  window.addEventListener('click', (e) => ((handled = e.defaultPrevented), e.preventDefault()), {
    once: true,
  })
  fireEvent(link(), event)
  return handled
}

describe('ItemLink', () => {
  beforeEach(() => {
    item.error = null
    toast.error.mockReset()
  })

  it('opens the item on top of the page and closes back to it', async () => {
    render(<ItemDialogProvider><ItemLink itemId="i1">Shirt</ItemLink></ItemDialogProvider>)
    expect(link()).toHaveAttribute('href', '/dashboard/wardrobe?item=i1')
    expect(click()).toBe(true)
    fireEvent.click(await screen.findByText('dialog i1'))
    expect(screen.queryByText('dialog i1')).not.toBeInTheDocument()
    expect(link()).toBeInTheDocument()
  })

  it('leaves a click with a modifier key to the browser', () => {
    render(<ItemDialogProvider><ItemLink itemId="i1">Shirt</ItemLink></ItemDialogProvider>)
    click({ metaKey: true })
    expect(screen.queryByText('dialog i1')).not.toBeInTheDocument()
  })

  it('reports an item that cannot be loaded', () => {
    item.error = new Error('gone')
    render(<ItemDialogProvider><ItemLink itemId="i1">Shirt</ItemLink></ItemDialogProvider>)
    click()
    expect(toast.error).toHaveBeenCalledOnce()
    expect(screen.queryByText('dialog i1')).not.toBeInTheDocument()
  })
})
