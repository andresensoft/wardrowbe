import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeHero, type HeroView } from '@/components/home/home-hero';
import { SWIPE_DISTANCE } from '@/components/home/stack-home';
import { api } from '@/lib/api';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { accessToken: 'jwt' }, status: 'authenticated' }),
}));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
  setAccessToken: vi.fn(),
}));

const VIEWS: HeroView[] = ['magazine', 'boutique', 'stack', 'plan'];

const piece = (id: string, type: string) => ({ id, type, name: `${id} ${type}`, thumbnail_url: `/${id}.jpg` });
const look = (id: string, extra = {}) => ({
  id,
  name: `Look ${id}`,
  occasion: 'casual',
  status: 'pending',
  scheduled_for: null,
  reasoning: `Reason ${id}`,
  items: [piece(`${id}1`, 'coat'), piece(`${id}2`, 'jeans'), piece(`${id}3`, 'boots')],
  ...extra,
});

let pending: ReturnType<typeof look>[];
let accepted: ReturnType<typeof look>[];

function renderHero(view: HeroView) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <HomeHero view={view} />
    </QueryClientProvider>,
  );
}

const settle = (id: string) => {
  pending = pending.filter((entry) => entry.id !== id);
};

beforeEach(() => {
  pending = [look('a'), look('b')];
  accepted = [];
  vi.mocked(api.get)
    .mockReset()
    .mockImplementation(async (path, options) => {
      if (path === '/users/me') return { timezone: 'UTC' };
      if (path === '/health/features') return { ai_ui_enabled: true };
      if (path === '/weather/current') {
        return { temperature: 6, temp_min: 2, temp_max: 9, precipitation_chance: 40, condition: 'rain' };
      }
      if (path === '/items') return { items: [{ ...piece('n1', 'coat') }], total: 1, has_more: false };
      if (path === '/outfits') {
        const outfits = options?.params?.status === 'accepted' ? accepted : pending;
        return { outfits, total: outfits.length };
      }
      return {};
    });
  vi.mocked(api.post)
    .mockReset()
    .mockImplementation(async (path) => {
      settle(path.split('/')[2]);
      return {};
    });
  vi.mocked(api.patch).mockReset().mockResolvedValue({});
});

describe.each(VIEWS)('%s home', (view) => {
  it('shows every piece of the first look', async () => {
    renderHero(view);
    for (const name of ['a1 coat', 'a2 jeans', 'a3 boots']) {
      expect((await screen.findAllByAltText(name)).length).toBeGreaterThan(0);
    }
  });

  it('accepts the look and moves on to the next', async () => {
    renderHero(view);
    fireEvent.click(await screen.findByRole('button', { name: view === 'stack' ? 'wear' : 'wearToday' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/outfits/a/accept'));
    await waitFor(() => expect(screen.queryAllByAltText('a1 coat')).toHaveLength(0));
    expect(screen.getAllByAltText('b1 coat').length).toBeGreaterThan(0);
  });

  it('brings the look back when accepting fails', async () => {
    vi.mocked(api.post).mockRejectedValue(new Error('offline'));
    renderHero(view);
    fireEvent.click(await screen.findByRole('button', { name: view === 'stack' ? 'wear' : 'wearToday' }));

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    await waitFor(() => expect(screen.getAllByAltText('a1 coat').length).toBeGreaterThan(0));
  });

  it('offers a new suggestion when no look is waiting', async () => {
    pending = [];
    renderHero(view);
    const link = await screen.findByRole('link', { name: 'weather.getOutfitSuggestion' });
    expect(link).toHaveAttribute('href', '/dashboard/suggest');
  });

  it('marks the look already chosen for today', async () => {
    accepted = [look('c', { status: 'accepted' })];
    renderHero(view);
    expect(await screen.findByText('chosen')).toBeInTheDocument();
    expect(screen.getAllByText('Look c').length).toBeGreaterThan(0);
  });
});

describe('look of another day', () => {
  it('is not offered as the look for today', async () => {
    pending = [look('a', { scheduled_for: '2031-01-01' })];
    renderHero('magazine');
    expect(await screen.findByRole('button', { name: 'wear' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'wearToday' })).not.toBeInTheDocument();
  });
});

describe('card stack', () => {
  const drag = async (distance: number, end: 'pointerUp' | 'pointerCancel' = 'pointerUp') => {
    const card = (await screen.findByAltText('a1 coat')).closest('article')!;
    // jsdom has no PointerEvent, so a mouse event stands in for it.
    const send = (type: string, clientX: number) => {
      const event = new MouseEvent(type, { bubbles: true, button: 0, clientX });
      Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 1 } });
      fireEvent(card, event);
    };
    send('pointerdown', 200);
    send('pointermove', 200 + distance);
    send(end.toLowerCase(), 200 + distance);
  };

  it('accepts on a swipe to the right', async () => {
    renderHero('stack');
    await drag(SWIPE_DISTANCE);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/outfits/a/accept'));
  });

  it('skips on a swipe to the left', async () => {
    renderHero('stack');
    await drag(-SWIPE_DISTANCE);
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/outfits/a/skip'));
  });

  it.each([
    ['a short swipe', SWIPE_DISTANCE - 1, 'pointerUp'],
    ['a swipe the browser took over', SWIPE_DISTANCE * 2, 'pointerCancel'],
  ] as const)('ignores %s', async (_, distance, end) => {
    renderHero('stack');
    await drag(distance, end);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe('day plan', () => {
  it('swaps a single piece', async () => {
    renderHero('plan');
    fireEvent.click((await screen.findAllByText('swap'))[0]);
    fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: /n1 coat/ }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/outfits/a', { items: ['n1', 'a2', 'a3'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
