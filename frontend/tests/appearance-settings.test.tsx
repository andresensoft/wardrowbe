import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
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

const root = document.documentElement;
let stored: Record<string, unknown>;

function renderSettings() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en" messages={{ settings }}>
        <AppearanceSync />
        <AppearanceSettings />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole('button', { name });
const section = (title: string) => {
  const found = screen.getAllByRole('button').find((element) => {
    return element.hasAttribute('aria-expanded') && element.textContent?.startsWith(title);
  });
  if (!found) throw new Error(`no section ${title}`);
  return found;
};

describe('AppearanceSettings', () => {
  beforeEach(() => {
    stored = { color_theme: 'sage', accent_color: null };
    setMode.mockReset();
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

  it('offers the movement of the tiles only with the mosaic home page', async () => {
    stored = { ...stored, theme_design: 'mosaic' };
    renderSettings();
    await waitFor(() => expect(root.dataset.design).toBe('mosaic'));

    fireEvent.click(section(settings.appearance.motion));
    fireEvent.click(button(settings.appearance.motions.stream));

    await waitFor(() => expect(button(settings.appearance.motions.stream)).toHaveAttribute('aria-pressed', 'true'));
    fireEvent.click(button(settings.appearance.designs.boutique));
    await waitFor(() => expect(() => section(settings.appearance.motion)).toThrow());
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

  it('returns to the accent of the colour', async () => {
    stored.accent_color = '#d9a514';
    renderSettings();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { accent_color: null }));
    expect(root.dataset.accent).toBeUndefined();
  });

  it('applies the font and the corners', async () => {
    renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    fireEvent.click(section('Font'));
    fireEvent.click(button('Book'));
    fireEvent.click(section('Corners'));
    fireEvent.click(button('Very round'));

    await waitFor(() => expect(root.dataset).toMatchObject({ font: 'book', corners: 'extra', colorTheme: 'sage' }));
    const update = { theme_font: 'book', theme_corners: 'extra' };
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', update));
  });

  it('keeps the style when the design changes', async () => {
    renderSettings();
    await waitFor(() => expect(root.dataset.colorTheme).toBe('sage'));

    fireEvent.click(button('Boutique'));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { theme_design: 'boutique' }));
    expect(root.dataset.colorTheme).toBe('sage');
  });

  it('brings back the style a design was drawn with', async () => {
    stored = { ...stored, theme_design: 'boutique', accent_color: '#d9a514' };
    renderSettings();

    fireEvent.click(await screen.findByRole('button', { name: 'Style as intended for Boutique' }));

    const update = { color_theme: 'sand', accent_color: null, theme_font: 'elegant', theme_corners: 'slight' };
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', update));
    expect(screen.getByText('Color, font and corners are as intended for Boutique.')).toBeInTheDocument();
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

  it('swaps one area and keeps the others', async () => {
    stored.theme_layout = { navigation: 'pill' };
    renderSettings();
    await waitFor(() => expect(section('Areas')).toHaveTextContent('Mixed'));
    fireEvent.click(section('Areas'));
    expect(button('Floating bar')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Wardrobe: Standard')).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button('Wardrobe: Boutique'));

    const theme_layout = { navigation: 'pill', closet: 'rail' };
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { theme_layout }));
    expect(document.cookie).toContain('WARDROWBE_APPEARANCE=sage..standard.clear.slight.-rail-pill');
  });

  it('returns to the layout of the design when the last own area goes', async () => {
    stored.theme_layout = { home: 'plan' };
    renderSettings();
    await waitFor(() => expect(section('Areas')).toHaveTextContent('Mixed'));
    fireEvent.click(section('Areas'));

    fireEvent.click(button('Home page: Standard'));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { theme_layout: null }));
    expect(section('Areas')).toHaveTextContent('Like Standard');
  });

  it('brings the layout of a design back when it is picked', async () => {
    stored.theme_layout = { home: 'plan' };
    renderSettings();
    await waitFor(() => expect(section('Areas')).toHaveTextContent('Mixed'));

    fireEvent.click(button('Boutique'));

    const update = { theme_design: 'boutique', theme_layout: null };
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', update));
  });
});
