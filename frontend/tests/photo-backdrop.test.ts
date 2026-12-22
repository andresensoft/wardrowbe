import { describe, expect, it } from 'vitest';
import { isWhite, plainBackdrop, type Rgb } from '@/lib/photo-backdrop';

const CREAM: Rgb = [241, 235, 228];

describe('plainBackdrop', () => {
  it('averages corners that differ only by compression noise', () => {
    expect(plainBackdrop([CREAM, [243, 235, 226], [239, 235, 230], CREAM])).toEqual(CREAM);
  });

  it('ignores a photo without a plain background', () => {
    expect(plainBackdrop([CREAM, CREAM, [120, 90, 60], CREAM])).toBeNull();
  });
});

it('tells white from cream', () => {
  expect(isWhite([254, 255, 253])).toBe(true);
  expect(isWhite(CREAM)).toBe(false);
});
