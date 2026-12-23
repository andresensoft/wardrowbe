import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CropPhotoDialog } from '@/components/crop-photo-dialog';
import { api } from '@/lib/api';

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { accessToken: 'jwt' }, status: 'authenticated' }),
}));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  api: { post: vi.fn() },
  setAccessToken: vi.fn(),
}));

const onClose = vi.fn();

function open(hasBackup = false) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CropPhotoDialog itemId="i1" imageUrl="/photo.jpg" hasBackup={hasBackup} onClose={onClose} />
    </QueryClientProvider>,
  );
  const frame = screen.getByTestId('crop-box').parentElement!;
  frame.getBoundingClientRect = () => ({ width: 200, height: 100 }) as DOMRect;
}

const cropButton = () => screen.getByRole('button', { name: 'titles.crop' });

function dragCorner() {
  const corner = screen.getByTestId('crop-se');
  corner.setPointerCapture = vi.fn();
  fireEvent(corner, new MouseEvent('pointerdown', { bubbles: true, clientX: 200, clientY: 100 }));
  fireEvent(corner, new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 75 }));
  fireEvent(corner, new MouseEvent('pointerup', { bubbles: true }));
}

beforeEach(() => {
  onClose.mockReset();
  vi.mocked(api.post).mockReset().mockResolvedValue({});
});

describe('cropping a photo', () => {
  it('sends what is left after dragging a corner', async () => {
    open();
    expect(cropButton()).toBeDisabled();
    dragCorner();
    fireEvent.click(cropButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith('/items/i1/crop', { left: 0, top: 0, width: 0.5, height: 0.75 });
  });

  it('stays open when the server refuses', async () => {
    vi.mocked(api.post).mockRejectedValue(new Error('offline'));
    open();
    dragCorner();
    fireEvent.click(cropButton());
    await waitFor(() => expect(cropButton()).toBeEnabled());
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    [true, 'crop.undoable'],
    [false, 'crop.permanent'],
  ])('says whether the whole photo can come back (backup: %s)', (hasBackup, text) => {
    open(hasBackup);
    expect(screen.getByText(new RegExp(text))).toBeInTheDocument();
  });
});
