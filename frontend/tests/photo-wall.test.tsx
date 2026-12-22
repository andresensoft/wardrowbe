import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { GarmentImage } from '@/components/closet/garment-image';
import { PhotoWall } from '@/components/closet/photo-wall';
import { readCorners, type Rgb } from '@/lib/photo-backdrop';

vi.mock('@/lib/photo-backdrop', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/photo-backdrop')>()),
  readCorners: vi.fn(),
}));

const photo = (color: Rgb) => vi.mocked(readCorners).mockReturnValueOnce([color, color, color, color]);

beforeEach(() => vi.mocked(readCorners).mockReset());

async function wallBehind(...colors: Rgb[]) {
  const { container } = render(
    <PhotoWall>
      {colors.map((_, index) => (
        <GarmentImage key={index} src={`/${index}.jpg`} alt={`photo ${index}`} sizes="1px" />
      ))}
    </PhotoWall>,
  );
  // One after another: next/image reports a loaded photo only once it is decoded.
  for (const [index, color] of Array.from(colors.entries())) {
    photo(color);
    fireEvent.load(screen.getByAltText(`photo ${index}`));
    await waitFor(() => expect(readCorners).toHaveBeenCalledTimes(index + 1));
  }
  return (container.firstElementChild as HTMLElement).style.getPropertyValue('--photo-wall');
}

it('paints the wall in the background colour of the first photo that is not white', async () => {
  expect(await wallBehind([255, 255, 255], [242, 235, 227], [230, 230, 230])).toBe('rgb(242 235 227)');
});

it('leaves the wall alone when every photo is white', async () => {
  expect(await wallBehind([255, 255, 255], [254, 254, 254])).toBe('');
});
