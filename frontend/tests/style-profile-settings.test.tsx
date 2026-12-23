import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StyleProfileSettings } from '@/components/settings/style-profile-settings';
import { api } from '@/lib/api';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { accessToken: 'jwt' }, status: 'authenticated' }),
}));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { get: vi.fn(), patch: vi.fn() },
  setAccessToken: vi.fn(),
}));

const stored = { casual: 70, formal: 20, sporty: 50, minimalist: 50, bold: 50 };
let current = stored;

beforeEach(() => {
  current = stored;
  vi.mocked(api.get).mockReset().mockImplementation(async () => ({ style_profile: current }));
  vi.mocked(api.patch).mockReset().mockImplementation(async (_, data) => {
    current = (data as { style_profile: typeof stored }).style_profile;
    return { style_profile: current };
  });
});

async function moveCasual() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StyleProfileSettings />
    </QueryClientProvider>,
  );
  const slider = (await screen.findAllByRole('slider'))[0];
  expect(slider).toHaveAttribute('aria-valuenow', '70');
  slider.focus();
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
}

describe('style profile', () => {
  it('saves a style as soon as it is moved, and keeps the others', async () => {
    await moveCasual();
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith('/users/me/preferences', { style_profile: { ...stored, casual: 80 } }),
    );
    expect(screen.getByText('80%')).toBeInTheDocument();
  });

  it('goes back to the stored value when saving fails', async () => {
    vi.mocked(api.patch).mockRejectedValue(new Error('offline'));
    await moveCasual();
    await waitFor(() => expect(screen.getByText('70%')).toBeInTheDocument());
  });
});
