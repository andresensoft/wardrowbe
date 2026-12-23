'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Plus, Search, Heart, Grid3X3, Loader2, AlertCircle, Droplets, ArrowUpDown, SlidersHorizontal, X, Download, ChevronRight, Sparkles, LayoutGrid, List as ListIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AddItemDialog } from '@/components/add-item-dialog';
import { ExportDialog } from '@/components/export-dialog';
import { AnalysisQueuePanel } from '@/components/analysis-queue-panel';
import { useAiUiEnabled } from '@/lib/hooks/use-features';
import { ClosetView } from '@/components/closet/closet-view';
import { FilterSheet } from '@/components/closet/filter-sheet';
import { QuickFilterBar } from '@/components/closet/quick-filter-bar';
import { ItemCardSkeleton } from '@/components/closet/item-card';
import { ItemDetailDialog } from '@/components/item-detail-dialog';
import { BulkActionToolbar, BulkSelection } from '@/components/bulk-action-toolbar';
import { useItems, useItem, useReanalyzeItem, useCancelAnalysis, useBulkDeleteItems, useBulkReanalyzeItems, useBulkCancelAnalysis, useBulkRotateItems, useBulkRemoveBackgroundItems, useRemoveBackground, useTaggingProgress, usePhotoJobRefresh, BulkItemFilters, BulkOperationParams, deriveQueueSummary } from '@/lib/hooks/use-items';
import { useLayout } from '@/lib/hooks/use-layout';
import { useQuickFilters, useRecountQuickFilters } from '@/lib/hooks/use-plugins';
import { quickFilterFields } from '@/lib/quick-filters';
import { useUserTimezone } from '@/lib/hooks/use-user';
import { usePreferences } from '@/lib/hooks/use-preferences';
import { useClothingTypes } from '@/lib/hooks/use-translated-constants';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination';
import { useTranslations } from 'next-intl';

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];
// A rail holds one kind of garment, so a short page would leave most rails nearly empty.
// A quick filter is for looking at everything of one kind, so it should rarely need a second page.
const LONG_PAGE_SIZE = 100;

const SORT_OPTIONS = [
  { value: 'created_at', order: 'desc' as const },
  { value: 'created_at', order: 'asc' as const },
  { value: 'last_worn', order: 'desc' as const },
  { value: 'last_worn', order: 'asc' as const },
  { value: 'wear_count', order: 'desc' as const },
  { value: 'wear_count', order: 'asc' as const },
  { value: 'name', order: 'asc' as const },
  { value: 'name', order: 'desc' as const },
] as const;

const SORT_LABEL_KEYS = [
  'newestFirst', 'oldestFirst', 'recentlyWorn', 'leastRecentlyWorn',
  'mostWorn', 'leastWorn', 'nameAZ', 'nameZA',
] as const;

function EmptyWardrobe({ onAddClick }: { onAddClick: () => void }) {
  const t = useTranslations('wardrobe');

  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      <div className="rounded-full bg-muted p-6 mb-4">
        <Grid3X3 className="h-12 w-12 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold mb-2">{t('empty.title')}</h3>
      <p className="text-muted-foreground mb-6 max-w-sm">
        {t('empty.description')}
      </p>
      <Button onClick={onAddClick}>
        <Plus className="mr-2 h-4 w-4" />
        {t('empty.addFirstItem')}
      </Button>
    </div>
  );
}

export default function WardrobePage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const userTimezone = useUserTimezone();
  const { closet } = useLayout();
  const isGallery = closet === 'gallery';
  const [asList, setAsList] = useState(false);
  const { data: preferences } = usePreferences();
  const neverSuggestedIds = new Set(preferences?.excluded_item_ids ?? []);
  const t = useTranslations('wardrobe');
  const tc = useTranslations('common');
  const tNav = useTranslations('nav');
  const clothingTypes = useClothingTypes();
  const [addDialogOpen, setAddDialogOpen] = useState(() => searchParams.get('add') === 'true');
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [queuePanelOpen, setQueuePanelOpen] = useState(false);
  const [selection, setSelection] = useState<BulkSelection>({
    mode: 'none',
    selectedIds: new Set(),
    excludedIds: new Set(),
  });
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [typeFilter, setTypeFilter] = useState<string>(() => searchParams.get('type') ?? 'all');
  const { data: quickFilters, isPending: quickFiltersPending } = useQuickFilters();
  const [quickFilterId, setQuickFilterId] = useState(() => searchParams.get('quick'));
  const quickFilter = quickFilters?.find((filter) => filter.id === quickFilterId);
  const offeredQuickFilters =
    quickFilters?.filter((filter) => filter.count > 0 || filter.id === quickFilterId) ?? [];
  const hasQuickFilters = offeredQuickFilters.length > 0;
  const [sortIndex, setSortIndex] = useState(() => {
    const raw = Number(searchParams.get('sort'));
    return Number.isInteger(raw) && raw >= 0 && raw < SORT_OPTIONS.length ? raw : 0;
  });
  const [needsWash, setNeedsWash] = useState<boolean | undefined>(() =>
    searchParams.get('needsWash') === 'true' ? true : undefined
  );
  const [favoriteFilter, setFavoriteFilter] = useState<boolean | undefined>(() =>
    searchParams.get('favorite') === 'true' ? true : undefined
  );
  const [showFilters, setShowFilters] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const [page, setPage] = useState(() => {
    const raw = Number(searchParams.get('page'));
    return Number.isInteger(raw) && raw > 0 ? raw : 1;
  });
  const defaultPageSize = closet === 'rail' || quickFilterId ? LONG_PAGE_SIZE : DEFAULT_PAGE_SIZE;
  const [pickedPageSize, setPageSize] = useState<number | null>(() => {
    const raw = Number(searchParams.get('pageSize'));
    return PAGE_SIZE_OPTIONS.includes(raw) ? raw : null;
  });
  const pageSize = pickedPageSize ?? defaultPageSize;
  const [dismissedErrors, setDismissedErrors] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = window.sessionStorage.getItem('wardrobe-dismissed-errors');
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  });

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        'wardrobe-dismissed-errors',
        JSON.stringify(Array.from(dismissedErrors))
      );
    } catch {
      // because sessionStorage can be unavailable (private browsing, quota), dismissal just won't persist
    }
  }, [dismissedErrors]);

  // Open item detail dialog from URL param (e.g. ?item=uuid from outfit pages)
  useEffect(() => {
    const itemParam = searchParams.get('item');
    if (itemParam && !detailItemId) {
      setDetailItemId(itemParam);
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  // The plugin that brought the button may be switched off by now.
  useEffect(() => {
    if (quickFilterId && !quickFiltersPending && !quickFilter) setQuickFilterId(null);
  }, [quickFilterId, quickFiltersPending, quickFilter]);

  // Keep filters/page/sort in the URL so a refresh or shared link preserves them
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    // It opened the dialog. Left in, a refresh would open it again.
    params.delete('add');

    if (search) params.set('search', search); else params.delete('search');
    if (quickFilterId) params.set('quick', quickFilterId); else params.delete('quick');
    if (typeFilter !== 'all') params.set('type', typeFilter); else params.delete('type');
    if (sortIndex !== 0) params.set('sort', String(sortIndex)); else params.delete('sort');
    if (needsWash) params.set('needsWash', 'true'); else params.delete('needsWash');
    if (favoriteFilter) params.set('favorite', 'true'); else params.delete('favorite');
    if (page !== 1) params.set('page', String(page)); else params.delete('page');
    if (pageSize !== defaultPageSize) params.set('pageSize', String(pageSize)); else params.delete('pageSize');

    const next = params.toString();
    if (next !== searchParams.toString()) {
      router.replace(next ? `/dashboard/wardrobe?${next}` : '/dashboard/wardrobe', { scroll: false });
    }
  }, [search, quickFilterId, typeFilter, sortIndex, needsWash, favoriteFilter, page, pageSize, defaultPageSize, searchParams, router]);

  const sortOption = SORT_OPTIONS[sortIndex];

  const listFilters: BulkItemFilters = {
    search: search || undefined,
    ...quickFilterFields(quickFilter),
    type: typeFilter !== 'all' ? typeFilter : undefined,
    needs_wash: needsWash,
    favorite: favoriteFilter,
    is_archived: false,
  };
  const filters = { ...listFilters, sort_by: sortOption.value, sort_order: sortOption.order };

  const activeFilterCount = [
    needsWash !== undefined,
    favoriteFilter !== undefined,
    typeFilter !== 'all',
  ].filter(Boolean).length;

  // Fetch items with automatic polling (faster when items are processing)
  // An address can name a button whose meaning is not loaded yet. Until then everything would match.
  const quickFilterUnknown = quickFilterId !== null && !quickFilter;
  const { data, isLoading: itemsLoading, error } = useItems(filters, page, pageSize, {
    enabled: !quickFilterUnknown,
  });
  const isLoading = itemsLoading || quickFilterUnknown;
  const { data: taggingProgress } = useTaggingProgress();
  const reanalyze = useReanalyzeItem();
  const cancelAnalysis = useCancelAnalysis();
  const bulkDelete = useBulkDeleteItems();
  const bulkReanalyze = useBulkReanalyzeItems();
  const bulkCancelAnalysis = useBulkCancelAnalysis();
  const bulkRotate = useBulkRotateItems();
  const bulkRemoveBackground = useBulkRemoveBackgroundItems();
  const removeBackground = useRemoveBackground();
  const aiUiEnabled = useAiUiEnabled();

  usePhotoJobRefresh(data?.items);
  const items = data?.items || [];
  const total = data?.total || 0;

  // An old address, or deleting the last items of the last page, can leave the page number too high.
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    if (data && data.items.length === 0 && page > lastPage) setPage(lastPage);
  }, [data, page, lastPage]);

  // Get selected item: try from list first, then fetch individually (for deep-link from outfit pages)
  const listItem = detailItemId ? items.find((i) => i.id === detailItemId) || null : null;
  const { data: fetchedItem } = useItem(detailItemId && !listItem ? detailItemId : '');
  const detailItem = listItem || fetchedItem || null;

  // Wardrobe-wide, from the server: counting the current page only capped the
  // badge at the page size, so a 100-image upload still read "20 analyzing".
  const queuedCount = taggingProgress?.queued ?? 0;
  const analyzingCount = taggingProgress?.analyzing ?? 0;
  // Failures come from the server for the same reason the other two do, but
  // dismissal is keyed on `${id}:${updated_at}` and only the current page
  // carries those versions, so off-page failures stay counted until seen.
  const dismissedOnPage = items.filter(
    (i) =>
      i.status === 'error' &&
      i.processing_kind !== 'background_removal' &&
      i.processing_kind !== 'rotate' &&
      dismissedErrors.has(`${i.id}:${i.updated_at}`)
  ).length;
  const errorCount = Math.max(0, (taggingProgress?.failed ?? 0) - dismissedOnPage);
  const queueSummary = deriveQueueSummary(taggingProgress);

  // Clear selection when filters change (but not page - allow cross-page selection)
  useEffect(() => {
    setSelection({ mode: 'none', selectedIds: new Set(), excludedIds: new Set() });
  }, [search, quickFilterId, typeFilter, needsWash, favoriteFilter, sortIndex]);

  useRecountQuickFilters(queuedCount + analyzingCount);

  const handleRetry = (itemId: string) => {
    reanalyze.mutate(itemId, {
      onSuccess: (data) => {
        if (data.status === 'cooldown' && data.retry_after_seconds) {
          toast.info(t('ai.retryCooldown', { seconds: data.retry_after_seconds }));
        }
      },
    });
  };

  const handleRetryBackgroundRemoval = (itemId: string) => {
    removeBackground.mutate({ id: itemId });
  };


  const handleCancelAnalysis = (itemId: string) => {
    cancelAnalysis.mutate(itemId);
  };

  const handleDismissError = (itemId: string) => {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;
    setDismissedErrors((prev) => new Set(prev).add(`${item.id}:${item.updated_at}`));
  };

  const handleSelect = (id: string, checked: boolean) => {
    setSelection((prev) => {
      if (prev.mode === 'all') {
        // In "select all" mode, toggle exclusion
        const next = new Set(prev.excludedIds);
        if (checked) {
          next.delete(id); // Remove from excluded = selected
        } else {
          next.add(id); // Add to excluded = deselected
        }
        return { ...prev, excludedIds: next };
      } else {
        // In "some" or "none" mode, toggle selection
        const next = new Set(prev.selectedIds);
        if (checked) {
          next.add(id);
        } else {
          next.delete(id);
        }
        return { mode: next.size > 0 ? 'some' : 'none', selectedIds: next, excludedIds: new Set() };
      }
    });
  };

  const handleSelectPage = () => {
    setSelection((prev) => {
      const pageFullySelected =
        (prev.mode === 'all' && prev.excludedIds.size === 0) ||
        (prev.mode === 'some' && prev.selectedIds.size === items.length && items.length > 0);
      if (pageFullySelected) {
        return { mode: 'none', selectedIds: new Set(), excludedIds: new Set() };
      }
      return { mode: 'some', selectedIds: new Set(items.map((i) => i.id)), excludedIds: new Set() };
    });
  };

  const handleSelectAllMatching = () => {
    setSelection({ mode: 'all', selectedIds: new Set(), excludedIds: new Set() });
  };

  const handleClearSelection = () => {
    setSelection({ mode: 'none', selectedIds: new Set(), excludedIds: new Set() });
  };

  // Build bulk operation params from selection state
  const getBulkParams = (): BulkOperationParams => {
    if (selection.mode === 'all') {
      return {
        select_all: true,
        excluded_ids: Array.from(selection.excludedIds),
        filters: listFilters,
      };
    } else {
      return {
        item_ids: Array.from(selection.selectedIds),
      };
    }
  };

  const handleBulkDelete = async () => {
    const params = getBulkParams();
    try {
      const result = await bulkDelete.mutateAsync(params);
      toast.success(t('bulkActions.deleteSuccess', { count: result.deleted }));
      if (result.failed > 0) {
        toast.error(t('bulkActions.deletePartialFailed', { count: result.failed }));
      }
      handleClearSelection();
    } catch {
      toast.error(t('bulkActions.deleteError'));
    }
  };

  const handleBulkReanalyze = async () => {
    const params = getBulkParams();
    try {
      const result = await bulkReanalyze.mutateAsync(params);
      if (result.queued > 0) {
        if (result.queued > 20) {
          toast.success(t('bulkActions.reanalyzeMany', { count: result.queued }));
        } else {
          toast.success(t('bulkActions.reanalyzeQueued', { count: result.queued }));
        }
      }
      if (result.skipped > 0) {
        // A batch that's entirely already-processing must not read as a bare
        // "0 items queued" success - surface the skip count explicitly.
        toast.info(t('bulkActions.reanalyzeSkipped', { count: result.skipped }));
      }
      if (result.cooldown > 0) {
        toast.info(t('bulkActions.reanalyzeCooldown', { count: result.cooldown }));
      }
      if (result.failed > 0) {
        toast.error(t('bulkActions.reanalyzePartialFailed', { count: result.failed }));
      }
      handleClearSelection();
    } catch {
      toast.error(t('bulkActions.reanalyzeError'));
    }
  };

  const handleCancelAllAnalysis = async () => {
    try {
      const result = await bulkCancelAnalysis.mutateAsync({ select_all: true });
      if (result.cancelled > 0) {
        toast.success(t('bulkActions.cancelAllQueued', { count: result.cancelled }));
      }
      if (result.errors.length > 0) {
        toast.error(t('bulkActions.cancelAllError'));
      }
    } catch {
      toast.error(t('bulkActions.cancelAllError'));
    }
  };

  const handleBulkRotate = async (direction: 'cw' | 'ccw') => {
    const params = getBulkParams();
    try {
      const result = await bulkRotate.mutateAsync({ ...params, direction });
      if (result.queued > 0) {
        toast.success(t('bulkActions.rotateQueued', { count: result.queued }));
      }
      if (result.skipped > 0) {
        toast.info(t('bulkActions.rotateSkipped', { count: result.skipped }));
      }
      if (result.failed > 0) {
        toast.error(t('bulkActions.rotatePartialFailed', { count: result.failed }));
      }
      handleClearSelection();
    } catch {
      toast.error(t('bulkActions.rotateError'));
    }
  };

  const handleBulkRemoveBackground = async () => {
    const params = getBulkParams();
    try {
      const result = await bulkRemoveBackground.mutateAsync(params);
      if (result.queued > 0) {
        toast.success(t('bulkActions.removeBackgroundQueued', { count: result.queued }));
      }
      if (result.skipped > 0) {
        toast.info(t('bulkActions.removeBackgroundSkipped', { count: result.skipped }));
      }
      if (result.already_done > 0) {
        toast.info(t('bulkActions.removeBackgroundAlreadyDone', { count: result.already_done }));
      }
      if (result.failed > 0) {
        toast.error(t('bulkActions.removeBackgroundPartialFailed', { count: result.failed }));
      }
      handleClearSelection();
    } catch {
      toast.error(t('bulkActions.removeBackgroundError'));
    }
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const pickQuickFilter = (id: string | null) => {
    setQuickFilterId(id);
    setTypeFilter('all');
    setPage(1);
  };

  const resetMoreFilters = () => {
    setTypeFilter('all');
    setNeedsWash(undefined);
    setFavoriteFilter(undefined);
    setPage(1);
  };

  const isFiltered = Boolean(search || quickFilterId) || activeFilterCount > 0;
  let countLine = t('itemCount', { count: total });
  if (hasQuickFilters && isFiltered) {
    // Blank while the next result loads, instead of a zero that is not true.
    if (!data) countLine = '\u00a0';
    else if (quickFilter) countLine = t('itemCountIn', { count: total, name: quickFilter.title });
    else countLine = t('itemCountFound', { count: total });
  }

  const filterButton = (
    <Button
      ref={filterButtonRef}
      variant={(showFilters && !hasQuickFilters) || activeFilterCount > 0 ? 'default' : 'outline'}
      size="icon"
      className={cn('relative shrink-0', hasQuickFilters && 'h-11 w-11')}
      onClick={() => setShowFilters((v) => !v)}
      aria-label={t('filtersToggle', { count: activeFilterCount })}
      aria-haspopup={hasQuickFilters ? 'dialog' : undefined}
      aria-expanded={showFilters}
    >
      <SlidersHorizontal className="h-4 w-4" />
      {activeFilterCount > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
          {activeFilterCount}
        </span>
      )}
    </Button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <h1 className={isGallery ? 'min-w-0 !text-[clamp(1.5rem,20vw_-_2.6rem,2.25rem)] font-normal text-foreground' : 'text-2xl font-bold tracking-tight'}>
              {isGallery ? tNav('wardrobe') : t('title')}
            </h1>
            <div className="flex items-center gap-1.5 sm:hidden">
              <Button
                onClick={() => setExportDialogOpen(true)}
                variant="outline"
                size="sm"
                aria-label={t('actions.export')}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button
                onClick={() => setAddDialogOpen(true)}
                size={isGallery ? 'icon' : 'sm'}
                className={isGallery ? 'h-11 w-11 rounded-full' : undefined}
                aria-label={t('actions.addItem')}
              >
                <Plus className={isGallery ? 'h-5 w-5' : 'h-4 w-4'} />
              </Button>
            </div>
          </div>
          {!isGallery && (
            <p className="text-sm text-muted-foreground">{countLine}</p>
          )}
          {(queuedCount > 0 || analyzingCount > 0 || errorCount > 0) && (
            <div className="flex items-center gap-2 mt-2">
              {analyzingCount > 0 && (
                <Badge variant="secondary" className="gap-1 text-xs">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {queueSummary.batchTotal > 0
                    ? t('ai.analyzingProgress', {
                        count: analyzingCount,
                        percent: queueSummary.percentComplete,
                      })
                    : t('ai.analyzingCount', { count: analyzingCount })}
                </Badge>
              )}
              {queuedCount > 0 && (
                <Badge variant="secondary" className="gap-1 text-xs">
                  {t('ai.queuedCount', { count: queuedCount })}
                </Badge>
              )}
              {aiUiEnabled && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  onClick={() => setQueuePanelOpen(true)}
                >
                  {t('ai.queue.open')}
                </Button>
              )}
              {(queuedCount > 0 || analyzingCount > 0) && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs"
                  disabled={bulkCancelAnalysis.isPending}
                  onClick={handleCancelAllAnalysis}
                >
                  {t('ai.cancelAll')}
                </Button>
              )}
              {errorCount > 0 && (
                <Badge variant="destructive" className="gap-1 text-xs">
                  <AlertCircle className="h-3 w-3" />
                  {t('ai.failedCount', { count: errorCount })}
                </Badge>
              )}
            </div>
          )}
        </div>
        <div className="hidden sm:flex items-center gap-2">
          <Button variant="outline" onClick={() => setExportDialogOpen(true)}>
            <Download className="mr-2 h-4 w-4" />
            {t('actions.export')}
          </Button>
          <Button onClick={() => setAddDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            {t('actions.addItem')}
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {/* Main row: search + sort + filter toggle */}
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('search')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <div className="flex gap-2">
            <Select
              value={String(sortIndex)}
              onValueChange={(v) => {
                setSortIndex(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger
                aria-label={t('sort.label')}
                title={t(`sort.${SORT_LABEL_KEYS[sortIndex]}`)}
                className={cn(
                  'w-10 shrink-0 justify-center p-0 [&>svg:last-child]:hidden',
                  sortIndex !== 0 && 'border-primary bg-primary text-primary-foreground'
                )}
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
              </SelectTrigger>
              <SelectContent align="end">
                {SORT_OPTIONS.map((opt, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {t(`sort.${SORT_LABEL_KEYS[i]}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!hasQuickFilters && filterButton}
          </div>
        </div>

        {hasQuickFilters && (
          <QuickFilterBar
            filters={offeredQuickFilters}
            activeId={quickFilterId}
            onPick={pickQuickFilter}
          >
            {filterButton}
          </QuickFilterBar>
        )}

        {aiUiEnabled && (
          <Button size="lg" className="w-full justify-between sm:w-auto" asChild>
            <Link href="/dashboard/suggest">
              <Sparkles className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              <span className={cn('flex-1 px-3 text-left', isGallery && 'font-heading text-xl italic')}>
                {tNav('suggestOutfit')}
              </span>
              <ChevronRight className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          </Button>
        )}

        {isGallery && (
          <div className="flex items-center justify-between gap-3">
            <p>{countLine}</p>
            <div className="flex overflow-hidden rounded-md border" role="group" aria-label={t('view.label')}>
              {([
                { list: false, icon: LayoutGrid, label: t('view.grid') },
                { list: true, icon: ListIcon, label: t('view.list') },
              ] as const).map(({ list, icon: Icon, label }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={asList === list}
                  aria-label={label}
                  onClick={() => setAsList(list)}
                  className={cn(
                    'grid h-11 w-11 place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                    asList === list && 'bg-secondary'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Expandable filter row */}
        {showFilters && hasQuickFilters && (
          <FilterSheet
            opener={filterButtonRef}
            onClose={() => setShowFilters(false)}
            quickFilter={quickFilter}
            type={typeFilter === 'all' ? null : typeFilter}
            onType={(type) => {
              setTypeFilter(type ?? 'all');
              setPage(1);
            }}
            favorite={favoriteFilter === true}
            onFavorite={(on) => {
              setFavoriteFilter(on || undefined);
              setPage(1);
            }}
            needsWash={needsWash === true}
            onNeedsWash={(on) => {
              setNeedsWash(on || undefined);
              setPage(1);
            }}
            pageSize={pageSize}
            pageSizes={PAGE_SIZE_OPTIONS}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            total={data?.total}
            onReset={resetMoreFilters}
          />
        )}
        {showFilters && !hasQuickFilters && (
          <div className="flex flex-wrap gap-2 items-center p-3 rounded-lg border bg-muted/30">
            <Select
              value={typeFilter}
              onValueChange={(value) => {
                setTypeFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[150px] h-8 text-xs">
                <SelectValue placeholder={t('allTypes')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('allTypes')}</SelectItem>
                {clothingTypes.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                setPageSize(Number(value));
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[130px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {t('pageSize', { count: size })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              variant={needsWash === true ? 'default' : 'outline'}
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => {
                setNeedsWash(needsWash === true ? undefined : true);
                setPage(1);
              }}
            >
              <Droplets className="h-3.5 w-3.5" />
              {t('needsWash')}
            </Button>

            <Button
              variant={favoriteFilter === true ? 'default' : 'outline'}
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => {
                setFavoriteFilter(favoriteFilter === true ? undefined : true);
                setPage(1);
              }}
            >
              <Heart className="h-3.5 w-3.5" />
              {t('favorites')}
            </Button>

            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 text-xs gap-1 ml-auto"
                onClick={resetMoreFilters}
              >
                <X className="h-3 w-3" />
                {t('clearFilters')}
              </Button>
            )}
          </div>
        )}
      </div>

      {error ? (
        <div className="text-center py-8">
          <p className="text-destructive">
            {t('errors.loadFailed')}
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => window.location.reload()}
          >
            {tc('retry')}
          </Button>
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <ItemCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        isFiltered ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground">
              {t('errors.noItemsFound')}
            </p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setSearch('');
                setQuickFilterId(null);
                resetMoreFilters();
              }}
            >
              {t('errors.clearFilters')}
            </Button>
          </div>
        ) : (
          <EmptyWardrobe onAddClick={() => setAddDialogOpen(true)} />
        )
      ) : (
        <ClosetView
          view={isGallery && asList ? 'list' : closet}
          items={items.map((item) => ({
            item,
            selected:
              selection.mode === 'all'
                ? !selection.excludedIds.has(item.id)
                : selection.selectedIds.has(item.id),
            onSelect: handleSelect,
            onRetry: aiUiEnabled ? handleRetry : undefined,
            onRetryBackgroundRemoval: handleRetryBackgroundRemoval,
            onCancelAnalysis: handleCancelAnalysis,
            onClick: () => setDetailItemId(item.id),
            onDismissError: handleDismissError,
            errorDismissed: dismissedErrors.has(`${item.id}:${item.updated_at}`),
            userTimezone,
            neverSuggested: neverSuggestedIds.has(item.id),
          }))}
        />
      )}

      <BulkActionToolbar
        selection={selection}
        totalItems={total}
        pageItems={items.length}
        onSelectAll={handleSelectPage}
        onSelectAllMatching={handleSelectAllMatching}
        onClear={handleClearSelection}
        onDelete={handleBulkDelete}
        onReanalyze={aiUiEnabled ? handleBulkReanalyze : undefined}
        onRotate={handleBulkRotate}
        onRemoveBackground={handleBulkRemoveBackground}
        onExport={() => setExportDialogOpen(true)}
        isDeleting={bulkDelete.isPending}
        isReanalyzing={bulkReanalyze.isPending}
        isRotating={bulkRotate.isPending}
        isRemovingBackground={bulkRemoveBackground.isPending}
        variant="items"
        pagination={{ page, pageSize, onPageChange: handlePageChange }}
      />

      <ExportDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        viewFilters={listFilters}
        totalCount={total}
        selection={selection.mode === 'none' ? null : getBulkParams()}
        selectedCount={
          selection.mode === 'all'
            ? Math.max(0, total - selection.excludedIds.size)
            : selection.selectedIds.size
        }
      />
      <AddItemDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />
      {aiUiEnabled && (
        <AnalysisQueuePanel
          open={queuePanelOpen}
          onOpenChange={setQueuePanelOpen}
          progress={taggingProgress}
          onRetry={handleRetry}
          retryPending={reanalyze.isPending}
        />
      )}
      <ItemDetailDialog
        item={detailItem}
        open={!!detailItemId}
        onOpenChange={(open) => {
          if (!open) {
            setDetailItemId(null);
            // Clear only the ?item= param, keep filters/page/sort intact
            if (searchParams.has('item')) {
              const params = new URLSearchParams(searchParams.toString());
              params.delete('item');
              const next = params.toString();
              router.replace(next ? `/dashboard/wardrobe?${next}` : '/dashboard/wardrobe', { scroll: false });
            }
          }
        }}
      />
    </div>
  );
}
