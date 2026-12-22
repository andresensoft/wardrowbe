export type Rgb = readonly [number, number, number];

/** How far two corners may differ, per channel, and still be the same plain background. */
const TOLERANCE = 12;
const WHITE_FROM = 250;

/** The one colour behind a garment, or null when the corners show a room rather than a backdrop. */
export function plainBackdrop(corners: readonly Rgb[]): Rgb | null {
  const channels = [0, 1, 2].map((channel) => corners.map((corner) => corner[channel]));
  if (channels.some((values) => Math.max(...values) - Math.min(...values) > TOLERANCE)) return null;
  const [r, g, b] = channels.map((values) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length));
  return [r, g, b];
}

export const isWhite = (color: Rgb) => color.every((channel) => channel >= WHITE_FROM);

const SAMPLE = 4;

export function readCorners(image: HTMLImageElement): Rgb[] | null {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (width < SAMPLE || height < SAMPLE) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  try {
    [0, width - SAMPLE].forEach((x, column) =>
      [0, height - SAMPLE].forEach((y, row) =>
        context.drawImage(image, x, y, SAMPLE, SAMPLE, column * 2 + row, 0, 1, 1),
      ),
    );
    const { data } = context.getImageData(0, 0, 4, 1);
    return [0, 4, 8, 12].map((start) => [data[start], data[start + 1], data[start + 2]] as const);
  } catch {
    // Photos served from another origin cannot be read; they keep the white tile.
    return null;
  }
}
