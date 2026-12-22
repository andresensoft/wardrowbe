import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfilePage from '@/app/dashboard/profile/page';
import { ClosetView } from '@/components/closet/closet-view';
import type { ItemViewProps } from '@/components/closet/item-card';
import { api } from '@/lib/api';

vi.mock('@/components/locale-switcher', () => ({ LocaleSwitcher: () => null }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), patch: vi.fn() },
  setAccessToken: vi.fn(),
}));

const renderWithClient = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {ui}
    </QueryClientProvider>,
  );

describe('gallery of the wardrobe', () => {
  const onClick = vi.fn();
  const props = {
    item: { id: 'i1', type: 'coat', name: 'Coat', primary_color: 'beige', status: 'ready', favorite: false, tags: {} },
    selected: false,
    onSelect: vi.fn(),
    onClick,
    userTimezone: 'UTC',
  } as unknown as ItemViewProps;

  beforeEach(() => {
    onClick.mockReset();
    vi.mocked(api.patch).mockReset().mockResolvedValue({ ...props.item, favorite: true });
  });

  it('marks a favorite without opening the item', async () => {
    renderWithClient(<ClosetView view="gallery" items={[props]} />);
    fireEvent.click(screen.getByRole('button', { name: 'favorites: Coat' }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/items/i1', { favorite: true }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('opens the item from its name', () => {
    renderWithClient(<ClosetView view="gallery" items={[props]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Coat' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('profile page', () => {
  const hrefs = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'));

  it.each([true, false])('leaves out the AI pages unless they are on: %s', async (ai_ui_enabled) => {
    vi.mocked(api.get).mockReset().mockResolvedValue({ ai_ui_enabled });
    renderWithClient(<ProfilePage />);
    await waitFor(() => expect(hrefs().includes('/dashboard/learning')).toBe(ai_ui_enabled));
    expect(hrefs()).toEqual(expect.arrayContaining(['/dashboard/settings', '/dashboard/notifications', '/dashboard/history']));
  });
});
