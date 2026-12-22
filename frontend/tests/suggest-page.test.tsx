import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SuggestPage from '@/app/dashboard/suggest/page'

vi.unmock('next-intl')

const post = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: { post, get: vi.fn(async () => undefined) },
}))
vi.mock('@/lib/hooks/use-weather', () => ({
  useWeather: () => ({ data: undefined, isLoading: false }),
}))
vi.mock('@/lib/hooks/use-preferences', () => ({
  usePreferences: () => ({ data: { default_occasion: 'casual' } }),
}))
vi.mock('@/components/shared/item-picker', () => ({ ItemPicker: () => null }))

const messages = Object.fromEntries(
  ['common', 'constants', 'errors', 'outfits', 'suggest', 'wardrobe'].map((ns) => [
    ns,
    JSON.parse(readFileSync(resolve(__dirname, '..', 'messages', 'en', `${ns}.json`), 'utf8')),
  ]),
)
const look = messages.suggest.look

const outfit = (n: number) => ({
  id: `o${n}`,
  occasion: 'casual',
  reasoning: `Look number ${n}`,
  highlights: [],
  items: [{ id: `i${n}`, type: 'shirt', name: `Shirt ${n}` }],
})

const calls = () => post.mock.calls.map(([path]) => path)
const button = (name: string) => screen.getByRole('button', { name })

async function suggest(count: number) {
  const outfits = Array.from({ length: count }, (_, n) => outfit(n + 1))
  post.mockImplementation(async (path: string) =>
    path === '/outfits/suggest-options' ? outfits : {},
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NextIntlClientProvider locale="en" messages={messages}>
        <SuggestPage />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  )
  fireEvent.click(button(messages.suggest.getSuggestion))
  await screen.findByText('Look number 1')
  post.mockClear()
}

describe('suggestions', () => {
  beforeEach(() => {
    post.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('keeps the chosen look on the page and skips the others', async () => {
    await suggest(3)
    fireEvent.click(button(look.wearToday))

    expect(await screen.findByRole('heading', { name: look.title })).toBeInTheDocument()
    expect(screen.getByText('Look number 1')).toBeInTheDocument()
    expect(button(look.chosen)).toBeDisabled()
    expect(screen.queryByRole('button', { name: look.notForMe })).not.toBeInTheDocument()
    expect(calls()).toEqual(['/outfits/o1/accept', '/outfits/o2/skip', '/outfits/o3/skip'])
  })

  it('never skips the chosen look when looking for another one', async () => {
    await suggest(2)
    fireEvent.click(button(look.wearToday))
    fireEvent.click(await screen.findByRole('button', { name: look.findAnother }))

    await waitFor(() => expect(calls()).toContain('/outfits/suggest-options'))
    expect(calls()).not.toContain('/outfits/o1/skip')
    await waitFor(() => expect(button(look.wearToday)).toBeEnabled())
    expect(screen.queryByRole('heading', { name: look.title })).not.toBeInTheDocument()
  })

  it('says so when choosing fails and leaves every look in place', async () => {
    await suggest(2)
    post.mockRejectedValueOnce(new Error('offline'))
    fireEvent.click(button(look.wearToday))

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(calls()).toEqual(['/outfits/o1/accept'])
    await waitFor(() => expect(button(look.wearToday)).toBeEnabled())
  })

  it('saves a look to the lookbook once, before or after choosing it', async () => {
    await suggest(1)
    fireEvent.click(button(look.save))

    await waitFor(() => expect(button(look.saved)).toBeDisabled())
    expect(post).toHaveBeenCalledWith('/outfits/o1/clone-to-lookbook', { name: 'Look number 1' })
    fireEvent.click(button(look.wearToday))
    await screen.findByRole('heading', { name: look.title })
    expect(button(look.saved)).toBeDisabled()
  })
})
