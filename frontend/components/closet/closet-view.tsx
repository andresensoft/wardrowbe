'use client';

import { Heart } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { ItemCard, ItemPhoto, type ItemViewProps } from '@/components/closet/item-card';
import { Hanger } from '@/components/closet/hanger';
import { PhotoWall } from '@/components/closet/photo-wall';
import { Checkbox } from '@/components/ui/checkbox';
import { GARMENT_GROUPS, garmentGroup } from '@/lib/garment-groups';
import { isUnauthorized } from '@/lib/errors';
import { normalizeColor } from '@/lib/colors';
import { useUpdateItem } from '@/lib/hooks/use-items';
import { useClothingColors, useSubtypeLabel, useTypeLabel } from '@/lib/hooks/use-translated-constants';
import type { Layout } from '@/lib/themes';
import { isArched } from '@/lib/mosaic';
import { cn } from '@/lib/utils';

interface ViewProps {
  items: ItemViewProps[];
}

const useItemName = () => {
  const typeLabel = useTypeLabel();
  return ({ item }: ItemViewProps) => item.name || typeLabel(item.type);
};

/** Opens the item through the click handler of the tile around it, and makes it reachable by keyboard. */
function NameButton({
  className,
  children,
  narrow = false,
}: {
  className?: string;
  children: React.ReactNode;
  /** For a narrow tile, where a name needs hyphens and one more line. */
  narrow?: boolean;
}) {
  return (
    <button type="button" className={cn('block max-w-full text-left focus-visible:outline-none', className)}>
      <span className={cn('break-words', narrow ? 'line-clamp-3 hyphens-auto' : 'line-clamp-2')}>{children}</span>
    </button>
  );
}

const TILE = 'cursor-pointer focus-within:ring-2 focus-within:ring-ring';
const SELECTED = 'ring-2 ring-primary';

function CardsView({ items }: ViewProps) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {items.map((props) => (
        <ItemCard key={props.item.id} {...props} />
      ))}
    </div>
  );
}

function LargeView({ items }: ViewProps) {
  const nameOf = useItemName();
  return (
    <div className="-mx-4 magazine-tiles grid grid-cols-2 sm:mx-0 md:grid-cols-3">
      {items.map((props, index) => {
        // Two by two between the full-width pictures; wider screens have three equal columns.
        const isWide = index % 5 === 0;
        return (
          <div
            key={props.item.id}
            onClick={props.onClick}
            className={cn('overflow-hidden rounded-lg bg-card', TILE, isWide && 'col-span-2 md:col-span-1', props.selected && SELECTED)}
          >
            <ItemPhoto
              {...props}
              large
              className={isWide ? 'aspect-[4/3] md:aspect-square' : undefined}
              imageClassName="p-3"
              sizes={isWide ? '(max-width: 768px) 100vw, 33vw' : '(max-width: 768px) 50vw, 33vw'}
            />
            <NameButton className="w-full px-3 py-2.5 text-sm">{nameOf(props)}</NameButton>
          </div>
        );
      })}
    </div>
  );
}

function RailView({ items }: ViewProps) {
  const t = useTranslations('wardrobe.groups');
  const nameOf = useItemName();
  return (
    <div className="-mx-4 space-y-6 sm:mx-0">
      {GARMENT_GROUPS.map((group) => {
        const garments = items.filter(({ item }) => garmentGroup(item.type) === group);
        if (garments.length === 0) return null;
        const hangs = group !== 'shoes' && group !== 'accessories';
        return (
          <section key={group} aria-label={t(group)}>
            <h2 className="px-4 text-xl sm:px-0">
              {t(group)} <span className="font-sans text-sm text-muted-foreground">{garments.length}</span>
            </h2>
            <PhotoWall className="relative mt-2 sm:overflow-hidden sm:rounded-lg">
              {hangs && <div className="brass-rail absolute inset-x-0 top-2" aria-hidden="true" />}
              <div className="flex snap-x gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:px-0 [&::-webkit-scrollbar]:hidden">
                {garments.map((props) => (
                  <div
                    key={props.item.id}
                    onClick={props.onClick}
                    className={cn('w-32 shrink-0 snap-start rounded-lg', TILE, 'focus-within:ring-inset')}
                  >
                    {hangs && <Hanger className="relative mx-auto block w-14" />}
                    <ItemPhoto
                      {...props}
                      small
                      className={cn('hung-photo -mt-1 h-36 w-32 aspect-auto', props.selected && SELECTED)}
                      sizes="128px"
                    />
                    <NameButton className="w-full px-1 py-1.5 text-center text-xs text-foreground/80">
                      {nameOf(props)}
                    </NameButton>
                  </div>
                ))}
              </div>
              {!hangs && <div className="wood-shelf" aria-hidden="true" />}
            </PhotoWall>
          </section>
        );
      })}
    </div>
  );
}

function GridView({ items }: ViewProps) {
  const nameOf = useItemName();
  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
      {items.map((props) => (
        <div
          key={props.item.id}
          onClick={props.onClick}
          className={cn('relative overflow-hidden rounded-lg bg-card', TILE, props.selected && SELECTED)}
        >
          <ItemPhoto
            {...props}
            small
            className="aspect-[3/4]"
            imageClassName="p-1.5"
            sizes="(max-width: 640px) 33vw, 17vw"
          />
          <NameButton className="sr-only">{nameOf(props)}</NameButton>
        </div>
      ))}
    </div>
  );
}

function ListView({ items }: ViewProps) {
  const t = useTranslations('wardrobe');
  const typeLabel = useTypeLabel();
  const subtypeLabel = useSubtypeLabel();
  const nameOf = useItemName();
  return (
    <ul className="divide-y overflow-hidden rounded-lg border bg-card">
      {items.map((props) => {
        const { item } = props;
        // A running or failed job needs room for its buttons.
        const needsRoom = item.status === 'processing' || (item.status === 'error' && !props.errorDismissed);
        return (
          <li
            key={item.id}
            onClick={props.onClick}
            className={cn(
              'flex items-center gap-3 px-3 py-2',
              TILE,
              'focus-within:ring-inset',
              props.selected && 'bg-accent'
            )}
          >
            <span className="-m-2 flex p-2" onClick={(event) => event.stopPropagation()}>
              <Checkbox
                checked={props.selected}
                onCheckedChange={(checked) => props.onSelect(item.id, checked === true)}
                aria-label={t('selectItem', { name: nameOf(props) })}
              />
            </span>
            <ItemPhoto
              {...props}
              small
              selectable={false}
              className={cn('shrink-0 overflow-hidden rounded-md', needsRoom ? 'w-32' : 'w-14')}
              sizes="128px"
            />
            <div className="min-w-0 flex-1">
              <NameButton className="w-full text-sm font-medium">{nameOf(props)}</NameButton>
              <p className="truncate text-xs text-muted-foreground">
                {typeLabel(item.type)}
                {item.subtype && ` • ${subtypeLabel(item.subtype)}`}
              </p>
            </div>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {t('wearCount', { count: item.wear_count })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function GalleryView({ items }: ViewProps) {
  const t = useTranslations('wardrobe');
  const nameOf = useItemName();
  const typeLabel = useTypeLabel();
  const clothingColors = useClothingColors();
  const updateItem = useUpdateItem();

  const toggleFavorite = async ({ item }: ItemViewProps) => {
    try {
      await updateItem.mutateAsync({ id: item.id, data: { favorite: !item.favorite } });
    } catch (error) {
      if (!isUnauthorized(error)) toast.error(t('itemDetail.actions.saveError'));
    }
  };

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
      {items.map((props, index) => {
        const { item } = props;
        const color = item.primary_color ? normalizeColor(item.primary_color) : null;
        const colorName = clothingColors.find(({ value }) => value === color)?.name ?? item.primary_color;
        return (
          <div
            key={item.id}
            onClick={props.onClick}
            className={cn('flex flex-col overflow-hidden rounded-lg bg-card shadow-sm', TILE, props.selected && SELECTED)}
          >
            <ItemPhoto
              {...props}
              small
              showFavorite={false}
              className={cn('m-2.5 mb-0 aspect-[6/7]', isArched(index) && 'rounded-b-sm rounded-t-full')}
              // The marks in the corners stay outside of the arch, so only the image is cut.
              imageClassName={cn(isArched(index) && 'rounded-b-sm rounded-t-full')}
              sizes="(max-width: 768px) 50vw, (max-width: 1280px) 25vw, 17vw"
            />
            <NameButton narrow className="w-full px-3 pt-2.5 font-heading text-lg italic leading-[1.1]">{nameOf(props)}</NameButton>
            <div className="mt-auto flex items-center justify-between pl-3 pr-1">
              <span className="min-w-0 truncate text-xs text-muted-foreground">{colorName ?? typeLabel(item.type)}</span>
              <button
                type="button"
                aria-pressed={item.favorite}
                aria-label={`${t('favorites')}: ${nameOf(props)}`}
                onClick={(event) => {
                  event.stopPropagation();
                  void toggleFavorite(props);
                }}
                className="grid h-11 w-10 shrink-0 place-items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <Heart
                  className={cn('h-[1.1rem] w-[1.1rem]', item.favorite && 'fill-current text-primary')}
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CLOSET_VIEWS: Record<Layout['closet'], (props: ViewProps) => React.ReactElement> = {
  cards: CardsView,
  large: LargeView,
  rail: RailView,
  grid: GridView,
  list: ListView,
  gallery: GalleryView,
};

export function ClosetView({ view, items }: ViewProps & { view: Layout['closet'] }) {
  const View = CLOSET_VIEWS[view];
  return (
    <div className="pb-20">
      <View items={items} />
    </div>
  );
}
