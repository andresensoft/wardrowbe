import { ITEM_ROLE } from '@/lib/generated/garment-vocabulary';

/** How a shop would sort a wardrobe: coarser than the outfit roles, from the outside in. */
export const GARMENT_GROUPS = ['outerwear', 'tops', 'bottoms', 'onePieces', 'shoes', 'accessories'] as const;

export type GarmentGroup = (typeof GARMENT_GROUPS)[number];

const GROUP_OF_ROLE: Record<string, GarmentGroup> = {
  outer_layer: 'outerwear',
  base_top: 'tops',
  mid_layer: 'tops',
  bottom: 'bottoms',
  full_body: 'onePieces',
  suit: 'onePieces',
  footwear: 'shoes',
};

const position = (type: string) => GARMENT_GROUPS.indexOf(garmentGroup(type));

export function inGroupOrder<T extends { type: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => position(a.type) - position(b.type));
}

export function garmentGroup(type: string): GarmentGroup {
  return GROUP_OF_ROLE[ITEM_ROLE[type] ?? ''] ?? 'accessories';
}
