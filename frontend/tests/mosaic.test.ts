import { describe, expect, it } from 'vitest';
import { SCENE_COUNT, assignTiles, sceneAt, turned, type MosaicContents } from '@/lib/mosaic';

const contents: MosaicContents = {
  weather: 'weather',
  actions: ['add', 'suggest'],
  newLooks: ['new 1', 'new 2'],
  savedLooks: ['saved 1', 'saved 2', 'saved 3'],
  pieces: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  fillers: ['wardrobe', 'outfits'],
};
const empty: MosaicContents = { ...contents, newLooks: [], savedLooks: [], pieces: [] };
const steps = Array.from({ length: SCENE_COUNT * 4 }, (_, step) => step);

const cells = (step: number, from = contents) =>
  sceneAt(step, from).flatMap(({ field: { x, y, w, h } }) =>
    Array.from({ length: w * h }, (_, i) => `${x + (i % w)}.${y + Math.floor(i / w)}`),
  );

describe('sceneAt', () => {
  it.each(steps)('covers every field of board %i once', (step) => {
    const all = ['0.0', '0.1', '0.2', '0.3', '1.0', '1.1', '1.2', '1.3'];
    expect(cells(step).sort()).toEqual(all);
  });

  it.each(steps)('shows the weather, a shortcut, looks and pieces on board %i, and nothing twice', (step) => {
    const keys = sceneAt(step, contents).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('weather');
    expect(keys.some((key) => contents.actions.includes(key))).toBe(true);
    expect(keys.some((key) => /^(new|saved)/.test(key))).toBe(true);
    expect(keys.some((key) => contents.pieces.includes(key))).toBe(true);
  });

  it('comes round to everything there is', () => {
    const seen = new Set(steps.flatMap((step) => sceneAt(step, contents).map(({ key }) => key)));
    for (const key of [...contents.actions, ...contents.newLooks, ...contents.savedLooks, ...contents.pieces]) {
      expect(seen).toContain(key);
    }
  });

  it.each(steps)('still shows shortcuts on board %i of an empty wardrobe', (step) => {
    const keys = sceneAt(step, empty).map(({ key }) => key);
    expect(new Set(keys)).toEqual(new Set(['weather', 'add', 'suggest', 'wardrobe', 'outfits']));
  });
});

it('lays a board on its side for wide screens', () => {
  expect(turned({ x: 1, y: 2, w: 1, h: 2 })).toEqual({ x: 2, y: 1, w: 2, h: 1 });
});

describe('assignTiles', () => {
  it('keeps the tile of a content that stays, and gives each other one a tile of its own', () => {
    const before = assignTiles({}, ['a', 'b', 'c']);
    const after = assignTiles(before, ['x', 'c', 'y']);
    expect(after.c).toBe(before.c);
    expect(new Set(Object.values(after))).toEqual(new Set([0, 1, 2]));
  });
});
