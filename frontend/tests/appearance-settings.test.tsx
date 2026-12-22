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

    const picker = screen.getByLabelText('Custom color');
    for (const value of ['#112233', '#223344', '#334455']) fireEvent.change(picker, { target: { value } });

    await waitFor(() => expect(api.patch).toHaveBeenCalled());
    expect(vi.mocked(api.patch).mock.calls).toEqual([['/users/me', { accent_color: '#334455' }]]);
    expect(root.dataset.accent).toBe('#334455');
  });

  it('returns to the theme default accent', async () => {
    stored.accent_color = '#d9a514';
    renderSettings();
    await waitFor(() => expect(button('Mustard')).toHaveAttribute('aria-pressed', 'true'));

    fireEvent.click(button('Theme default'));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/users/me', { accent_color: null }));
    expect(root.dataset.accent).toBeUndefined();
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
});
