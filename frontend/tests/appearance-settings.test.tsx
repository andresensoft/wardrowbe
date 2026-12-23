import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { AppearanceDetails } from '@/components/appearance-details';
import { AppearanceSettings } from '@/components/appearance-settings';
import { AppearanceSync } from '@/components/appearance-sync';
import settings from '@/messages/en/settings.json';

vi.unmock('next-intl');

const setMode = vi.hoisted(() => vi.fn());

vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'system', setTheme: setMode }) }));
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { accessToken: 'jwt' }, status: 'authenticated' }),
}));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), patch: vi.fn() },
  setAccessToken: vi.fn(),
}));

// Looking up a role takes long among the many shapes of the pictures.
configure({ asyncUtilTimeout: 4000 });

const root = document.documentElement;
let stored: Record<string, unknown>;

const toast = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast }));

function renderSettings(page = <AppearanceSettings />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={{ settings }}>
        <AppearanceSync />
        {page}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const pickArea = (area: string, view: string) => {
  const select = screen.getByRole('combobox', { name: area });
  select.focus();
  fireEvent.keyDown(select, { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: view }));
};

describe('AppearanceSettings', () => {
  beforeEach(() => {
    stored = { color_theme: 'sage', accent_color: null };
    setMode.mockReset();
    toast.mockReset();
    vi.mocked(api.get).mockReset().mockImplementation(async () => ({ ...stored }));
    vi.mocked(api.patch)
      .mockReset()
      .mockImplementation(async (_path, update) => {
        stored = { ...stored, ...(update as object) };
        return stored;
      });
  });

  it('shows and applies the theme stored in the account', async () => {
    renderSettings();

    await waitFor(() => expect(button('Sage')).toHaveAttribute('aria-pressed', 'true'));
    expect(root.dataset.colorTheme).toBe('sage');
  });

  it('applies a theme at once and saves it to the account', async () => {
    renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    fireEvent.click(button('Bordeaux'));

    await waitFor(() => expect(root.dataset.colorTheme).toBe('bordeaux'));
    expect(api.patch).not.toHaveBeenCalled();
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { color_theme: 'bordeaux' }));
  });

  it('saves only the last colour of a drag in the colour picker', async () => {
    renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    const picker = screen.getByLabelText('Custom accent color');
    for (const value of ['#112233', '#223344', '#334455']) fireEvent.change(picker, { target: { value } });

    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls).toEqual([['/users/me', { accent_color: '#334455' }]]);
    expect(root.dataset.accent).toBe('#334455');
  });

  it('returns to the accent of a colour that is picked', async () => {
    stored.accent_color = '#d9a514';
    renderSettings();
    expect(await screen.findByText('Custom')).toBeInTheDocument();

    fireEvent.click(button('Sage'));

    const update = { color_theme: 'sage', accent_color: null };
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', update));
    expect(root.dataset.accent).toBeUndefined();
  });

  const boutique = {
    theme_design: 'boutique',
    color_theme: 'sand',
    accent_color: null,
    theme_font: 'elegant',
    theme_corners: 'slight',
    theme_layout: null,
  };

  it('brings the style and the layout with a design, and can take that back', async () => {
    stored = { ...stored, theme_layout: { home: 'plan' } };
    renderSettings();
    await waitFor(() => expect(button('Sage')).toHaveAttribute('aria-pressed', 'true'));

    fireEvent.click(button('Boutique'));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', boutique));
    expect(root.dataset).toMatchObject({ design: 'boutique', colorTheme: 'sand', font: 'elegant' });

    toast.mock.calls[0][1].action.onClick();
    await waitFor(() => expect(root.dataset).toMatchObject({ design: 'standard', colorTheme: 'sage' }));
    await waitFor(() => expect(stored).toMatchObject({ theme_design: 'standard', theme_layout: { home: 'plan' } }));
  });

  it('has nothing to take back when only the design was picked before', async () => {
    stored = { ...boutique, theme_layout: { motion: 'still' } };
    renderSettings();
    await waitFor(() => expect(button('Boutique')).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.queryByRole('button', { name: /^Reset/ })).not.toBeInTheDocument();

    fireEvent.click(button('Mosaic'));

    await waitFor(() => expect(stored).toMatchObject({ theme_design: 'mosaic', theme_layout: { motion: 'still' } }));
    expect(toast).not.toHaveBeenCalled();
  });

  it('resets a design that was changed', async () => {
    stored = { ...boutique, theme_corners: 'extra', theme_layout: { closet: 'list' } };
    renderSettings();

    fireEvent.click(await screen.findByRole('button', { name: 'Reset Boutique' }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', boutique));
    expect(screen.queryByRole('button', { name: 'Reset Boutique' })).not.toBeInTheDocument();
  });

  it('goes back to the stored theme when saving fails', async () => {
    vi.mocked(api.patch).mockRejectedValue(new Error('offline'));
    renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    fireEvent.click(button('Midnight blue'));
    await waitFor(() => expect(root.dataset.colorTheme).toBe('midnight'));

    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));
  });

  it('saves a pending choice when the page is left', async () => {
    const { unmount } = renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    fireEvent.click(button('Bordeaux'));
    unmount();

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { color_theme: 'bordeaux' }));
  });

  it('switches the mode on this device without touching the account', async () => {
    renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    fireEvent.click(button('Dark'));

    expect(setMode).toHaveBeenCalledWith('dark');
    expect(api.patch).not.toHaveBeenCalled();
  });

  it('leads to the details', async () => {
    renderSettings();
    const link = screen.getByRole('link', { name: /Fine-tuning/ });
    expect(link).toHaveAttribute('href', '/dashboard/settings/appearance/details');
    expect(link).not.toHaveTextContent('Movement');
  });

  describe('details', () => {
    it('applies the font and the corners', async () => {
      renderSettings(<AppearanceDetails />);
      await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

      fireEvent.click(button('Book'));
      fireEvent.click(button('Very round'));

      await waitFor(() => expect(root.dataset).toMatchObject({ font: 'book', corners: 'extra', colorTheme: 'sage' }));
      const update = { theme_font: 'book', theme_corners: 'extra' };
      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', update));
    });

    it('swaps one area and keeps the others', async () => {
      stored.theme_layout = { navigation: 'pill' };
      renderSettings(<AppearanceDetails />);
      await waitFor(() => expect(screen.getByRole('combobox', { name: 'Menu on phones' })).toHaveTextContent('Floating bar'));
      expect(screen.getByRole('combobox', { name: 'Wardrobe' })).toHaveTextContent('Standard');

      pickArea('Wardrobe', 'Boutique');

      const theme_layout = { navigation: 'pill', closet: 'rail' };
      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { theme_layout }));
      expect(document.cookie).toContain('WARDROWBE_APPEARANCE=sage..standard.clear.slight.-rail-pill');
    });

    it('returns to the layout of the design when the last own area goes', async () => {
      stored.theme_layout = { home: 'plan' };
      renderSettings(<AppearanceDetails />);
      await waitFor(() => expect(screen.getByRole('combobox', { name: 'Home page' })).toHaveTextContent('Compact'));

      pickArea('Home page', 'Standard');

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { theme_layout: null }));
    });

    it('offers the movement of the tiles only with the mosaic home page', async () => {
      stored = { ...stored, theme_design: 'mosaic' };
      renderSettings(<AppearanceDetails />);
      fireEvent.click(await screen.findByRole('button', { name: settings.appearance.motions.stream }));
      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { theme_layout: { motion: 'stream' } }));

      pickArea('Home page', 'Boutique');

      await waitFor(() => expect(screen.queryByRole('button', { name: settings.appearance.motions.stream })).not.toBeInTheDocument());
    });
  });
});
