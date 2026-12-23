/** Where a tile sits on a board of 2 by 4 fields, and how many fields it covers. */
export interface Field {
  x: number;
  y: number;
  w: 1 | 2;
  h: 1 | 2;
}

export type Shape = 'small' | 'tall' | 'wide';

export const shapeOf = ({ w, h }: Pick<Field, 'w' | 'h'>): Shape => (h > w ? 'tall' : w > h ? 'wide' : 'small');

/** The same board lying on its side, 4 by 2 fields, for wide screens. */
export const turned = ({ x, y, w, h }: Field): Field => ({ x: y, y: x, w: h, h: w });

const field = (x: number, y: number, w: 1 | 2 = 1, h: 1 | 2 = 1): Field => ({ x, y, w, h });

/**
 * Every arrangement fills the board with two large tiles, which come first, and four small ones. Each is
 * symmetrical, either mirrored or turned by half.
 */
const ARRANGEMENTS: readonly (readonly Field[])[] = [
  [field(0, 0, 1, 2), field(1, 2, 1, 2), field(1, 0), field(0, 2), field(1, 1), field(0, 3)],
  [field(0, 1, 2, 1), field(0, 2, 2, 1), field(1, 0), field(0, 3), field(0, 0), field(1, 3)],
  [field(0, 1, 1, 2), field(1, 1, 1, 2), field(1, 3), field(1, 0), field(0, 0), field(0, 3)],
  [field(0, 0, 2, 1), field(0, 3, 2, 1), field(1, 1), field(0, 2), field(0, 1), field(1, 2)],
  [field(1, 0, 1, 2), field(0, 2, 1, 2), field(0, 0), field(1, 3), field(0, 1), field(1, 2)],
];

export const SCENE_COUNT = ARRANGEMENTS.length;
/** The arrangement whose large tile on top belongs to the weather. */
const WEATHER_SCENE = 3;

/** What the tiles can show, each named by a key that is unique on a board. */
export interface MosaicContents {
  weather: string;
  /** Shortcuts, of which every board has at least one. */
  actions: readonly string[];
  newLooks: readonly string[];
  savedLooks: readonly string[];
  pieces: readonly string[];
  /** Stand in while the wardrobe is too small to fill a board. */
  fillers: readonly string[];
}

export interface PlacedTile {
  key: string;
  field: Field;
}

/** `list`, starting at its entry number `start` and going round. */
function from<T>(list: readonly T[], start: number): T[] {
  const first = list.length > 0 ? start % list.length : 0;
  return [...list.slice(first), ...list.slice(0, first)];
}

/** The board of one step: what it shows moves on with every step, and nothing is on it twice. */
export function sceneAt(step: number, contents: MosaicContents): PlacedTile[] {
  const { weather, actions, newLooks, savedLooks, pieces, fillers } = contents;
  const scene = step % SCENE_COUNT;
  const fields = ARRANGEMENTS[scene];
  const isWeatherLarge = scene === WEATHER_SCENE;
  const taken = new Set<string>();
  const take = (candidates: readonly string[]) => {
    const key = candidates.find((candidate) => !taken.has(candidate));
    if (key !== undefined) taken.add(key);
    return key;
  };

  const nextNew = from(newLooks, step);
  const nextSaved = from(savedLooks, step);
  // A board shows up to four pieces, so the next one starts behind them.
  const nextPieces = from(pieces, step * 3);
  const rest = [...nextPieces, ...fillers, ...actions];

  const large = isWeatherLarge
    ? [take([weather]), take([...(step % 2 ? nextNew : nextSaved), ...nextSaved, ...nextNew, ...rest])]
    : [take([...nextNew, ...nextSaved, ...rest]), take([...nextSaved, ...nextNew, ...rest])];
  const small = [
    take(isWeatherLarge ? from(actions, step + 1) : [weather]),
    take([...from(actions, step), ...rest]),
    take(rest),
    take(rest),
  ];
  return [...large, ...small].flatMap((key, index) => (key === undefined ? [] : [{ key, field: fields[index] }]));
}

/**
 * Gives every content of the next board one of the tiles on screen. A content that stays keeps its tile,
 * so that it glides to its new place, and the others take over the tiles that are left.
 */
export function assignTiles(before: Readonly<Record<string, number>>, keys: readonly string[]): Record<string, number> {
  const kept = keys.filter((key) => key in before);
  const used = new Set(kept.map((key) => before[key]));
  const free = keys.map((_, id) => id).filter((id) => !used.has(id));
  return Object.fromEntries(keys.map((key) => [key, before[key] ?? free.shift() ?? keys.length]));
}

/** In a closet of two columns every other tile on a diagonal has a round top. */
export const isArched = (index: number) => index % 4 === 0 || index % 4 === 3;
