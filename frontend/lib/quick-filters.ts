import type { QuickFilter } from '@/lib/hooks/use-plugins';
import type { ItemFilter } from '@/lib/types';

/** What a button stands for, in the fields that the item list and the bulk actions understand. */
export function quickFilterFields(
  filter: QuickFilter | undefined
): Pick<ItemFilter, 'types' | 'name_contains' | 'name_excludes'> {
  if (!filter) return {};
  return {
    types: filter.types.length > 0 ? filter.types : undefined,
    name_contains: filter.name_contains ?? undefined,
    name_excludes: filter.name_excludes ?? undefined,
  };
}
