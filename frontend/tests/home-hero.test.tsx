import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

describe('mosaic home', () => {
  const favorite = { ...piece('f1', 'sweater'), favorite: true };
  const answers = { favorites: [favorite], recent: [favorite, piece('n1', 'coat')], saved: [] as ReturnType<typeof look>[] };

  beforeEach(() => {
    answers.saved = [];
    const usual = vi.mocked(api.get).getMockImplementation()!;
    vi.mocked(api.get).mockImplementation(async (path, options) => {
      if (path === '/items') {
        const items = options?.params?.favorite ? answers.favorites : answers.recent;
        return { items, total: items.length, has_more: false };
      }
      if (path === '/outfits' && options?.params?.is_lookbook) {
        return { outfits: answers.saved, total: answers.saved.length };
      }
      return usual(path, options);
    });
  });

  const newLook = () => screen.findByRole('button', { name: 'newLook: Look a' });
  const openNew = async () => {
    fireEvent.click(await newLook());
    return screen.findByRole('dialog', { name: 'Look a' });
  };

  it('shows every piece of a new look on its tile', async () => {
    pending = [look('a', { items: ['coat', 'sweater', 'jeans', 'belt', 'boots'].map((type, i) => piece(`a${i}`, type)) })];
    renderHero('mosaic');
    expect((await newLook()).querySelectorAll('img')).toHaveLength(5);
  });

  it('opens a new look and accepts it', async () => {
    renderHero('mosaic');
    const page = await openNew();
    for (const name of ['a1 coat', 'a2 jeans', 'a3 boots']) expect(within(page).getByAltText(name)).toBeInTheDocument();

    fireEvent.click(within(page).getByRole('button', { name: 'wearToday' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/outfits/a/accept'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows another look on the open page', async () => {
    renderHero('mosaic');
    fireEvent.click(within(await openNew()).getByRole('button', { name: 'another' }));
    expect(await screen.findByRole('dialog', { name: 'Look b' })).toBeInTheDocument();
  });

  it('calls a look what the outfits page calls it, and says so only once', async () => {
    pending = [look('a', { name: null, reasoning: 'Grey with a white accent', highlights: ['Warm enough'] })];
    renderHero('mosaic');
    fireEvent.click(await screen.findByRole('button', { name: 'newLook: Grey with a white accent' }));
    const page = await screen.findByRole('dialog', { name: 'Grey with a white accent' });
    // Once for screen readers as the title of the page, and once to be seen.
    expect(within(page).getAllByText('Grey with a white accent')).toHaveLength(2);
    expect(within(page).getByText('Warm enough')).toBeInTheDocument();
  });

  it('does not call a suggestion of an earlier day new', async () => {
    pending = [look('a', { scheduled_for: '2020-01-01' })];
    renderHero('mosaic');
    expect(await screen.findByRole('button', { name: 'suggestion: Look a' })).toBeInTheDocument();
    expect(screen.queryByText('new')).not.toBeInTheDocument();
  });

  it('gives the focus back to the tile', async () => {
    renderHero('mosaic');
    const page = await openNew();
    fireEvent.click(within(page).getByRole('button', { name: 'close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'newLook: Look a' })).toHaveFocus());
  });

  it('moves on to other tiles after a while, but not under an open page', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderHero('mosaic');
      const page = await openNew();
      act(() => void vi.advanceTimersByTime(20_000));
      expect(screen.queryByRole('link', { name: 'createOutfit', hidden: true })).not.toBeInTheDocument();

      fireEvent.click(within(page).getByRole('button', { name: 'close' }));
      // The tile has the focus back, which a mouse would not show.
      (document.activeElement as HTMLElement).blur();
      act(() => void vi.advanceTimersByTime(7_000));
      act(() => void vi.advanceTimersByTime(2_000));
      expect(screen.getByRole('link', { name: 'createOutfit' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'addItem' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the figures of the weather', async () => {
    renderHero('mosaic');
    fireEvent.click(await screen.findByRole('button', { name: /6°/ }));
    expect(within(await screen.findByRole('dialog')).getByText('weatherLow')).toBeInTheDocument();
  });

  it('leads to a favorite piece, a saved outfit and the shortcuts', async () => {
    answers.saved = [look('s')];
    renderHero('mosaic');
    expect(await screen.findByRole('link', { name: /f1 sweater/ })).toHaveAttribute('href', '/dashboard/wardrobe?item=f1');
    expect(screen.getByRole('link', { name: 'addItem' })).toHaveAttribute('href', '/dashboard/wardrobe?add=true');

    fireEvent.click(await screen.findByRole('button', { name: 'favoriteLook: Look s' }));
    const page = await screen.findByRole('dialog', { name: 'Look s' });
    expect(within(page).getByRole('link', { name: 'saved' })).toHaveAttribute('href', '/dashboard/outfits?filter=my-looks');
  });

  it('fills the board with shortcuts while the wardrobe is empty', async () => {
    pending = [];
    answers.favorites = [];
    answers.recent = [];
    renderHero('mosaic');
    expect(await screen.findByRole('link', { name: 'createOutfit' })).toHaveAttribute('href', '/dashboard/suggest');
    expect(screen.getByRole('link', { name: 'addItem' })).toBeInTheDocument();
    answers.favorites = [favorite];
    answers.recent = [favorite, piece('n1', 'coat')];
  });

  it('marks the look already chosen for today', async () => {
    accepted = [look('c', { status: 'accepted' })];
    renderHero('mosaic');
    expect(await screen.findByRole('button', { name: /wearing.*Look c/ })).toBeInTheDocument();
  });

  it('can be tried again when the looks fail to load', async () => {
    const usual = vi.mocked(api.get).getMockImplementation()!;
    vi.mocked(api.get).mockImplementation(async (path, options) => {
      if (path === '/outfits' && options?.params?.status === 'pending') throw new Error('offline');
      return usual(path, options);
    });
    renderHero('mosaic');
    expect(await screen.findByRole('button', { name: /retry/ })).toBeInTheDocument();
  });
});
