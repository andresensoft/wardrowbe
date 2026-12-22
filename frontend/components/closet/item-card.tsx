import { AlertCircle, Droplets, EyeOff, Heart, Loader2, RefreshCw, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { GarmentImage } from '@/components/closet/garment-image';
import { AnalysisFailureReason } from '@/components/analysis-failure-reason';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { colorSwatch, normalizeColor } from '@/lib/colors';
import { formatAnalyzingElapsed, tagProcessingLabel } from '@/lib/hooks/use-items';
import { useClothingColors, useSubtypeLabel, useTypeLabel } from '@/lib/hooks/use-translated-constants';
import type { Item } from '@/lib/types';
import { cn, formatWornAgo, getWornAgoColorClass } from '@/lib/utils';

export interface ItemViewProps {
  item: Item;
  selected: boolean;
  onSelect: (id: string, checked: boolean) => void;
  onRetry?: (id: string) => void;
  onRetryBackgroundRemoval?: (id: string) => void;
  onCancelAnalysis?: (id: string) => void;
  onClick?: () => void;
  onDismissError?: (id: string) => void;
  errorDismissed?: boolean;
  userTimezone: string;
  neverSuggested?: boolean;
}

/** The photo with everything that sits on it: selection, markers and the state of a running job. */
export function ItemPhoto({
  item,
  selected,
  onSelect,
  onRetry,
  onRetryBackgroundRemoval,
  onCancelAnalysis,
  onDismissError,
  errorDismissed,
  neverSuggested,
  className,
  imageClassName,
  sizes,
  small = false,
  large = false,
  selectable = true,
  showFavorite = true,
}: ItemViewProps & {
  className?: string;
  imageClassName?: string;
  sizes: string;
  /** Leaves out the failure reason, which a narrow photo has no room for. */
  small?: boolean;
  /** Loads the medium rendition, for a photo wider than a thumbnail. */
  large?: boolean;
  /** False where the view has its own checkbox next to the photo. */
  selectable?: boolean;
  /** False where the view has its own heart to tap. */
  showFavorite?: boolean;
}) {
  const typeLabel = useTypeLabel();
  const t = useTranslations('wardrobe');
  const tc = useTranslations('common');
  const photoUrl = (large && item.medium_url) || item.thumbnail_url;
  const isProcessing = item.status === 'processing';
  const isError = item.status === 'error' && !errorDismissed;
  const isBackgroundRemovalKind = item.processing_kind === 'background_removal';
  const isRotateKind = item.processing_kind === 'rotate';
  // Neither rotation nor background removal touches AI tagging, so their
  // failures must not be reported as an analysis failure or offer its retry.
  const isImageOpKind = isBackgroundRemovalKind || isRotateKind;

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <div className={cn('group relative aspect-square bg-white', className)}>
      {photoUrl ? (
        <GarmentImage src={photoUrl} alt={item.name || typeLabel(item.type)} className={imageClassName} sizes={sizes} />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-muted text-muted-foreground text-sm">
          {typeLabel(item.type)}
        </div>
      )}
      {/* Checkbox in top-left */}
      {selectable && (
        <div
          className={`absolute top-2 left-2 z-10 transition-opacity ${
            selected ? 'opacity-100' : '[@media(hover:hover)]:opacity-0 group-hover:opacity-100'
          }`}
          onClick={handleCheckboxClick}
        >
          <Checkbox
            checked={selected}
            onCheckedChange={(checked) => onSelect(item.id, checked === true)}
            className="bg-background/80 backdrop-blur-sm"
          />
        </div>
      )}
      {showFavorite && item.favorite && (
        <div className="absolute top-2 right-2 z-10">
          <Heart className="h-4 w-4 fill-red-500 text-red-500" />
        </div>
      )}
      {neverSuggested && (
        <div className="absolute bottom-2 left-2 z-10">
          <div className="bg-background/80 text-muted-foreground backdrop-blur-sm rounded-full p-1" title={t('neverSuggested')}>
            <EyeOff className="h-3.5 w-3.5" />
          </div>
        </div>
      )}
      {item.needs_wash && (
        <div className="absolute bottom-2 right-2 z-10">
          <div className="bg-amber-500/90 text-white rounded-full p-1" title={t('needsWash')}>
            <Droplets className="h-3.5 w-3.5" />
          </div>
        </div>
      )}
      {isProcessing && (
        <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2">
          <Loader2 className="h-6 w-6 text-white animate-spin" />
          <span className="text-white text-xs font-medium">
            {(() => {
              const label = tagProcessingLabel(item);
              if (label === 'removing_background') {
                return item.ai_started_at
                  ? t('ai.removingBackgroundElapsed', {
                      elapsed: formatAnalyzingElapsed(item.ai_started_at),
                    })
                  : t('ai.removeBackgroundQueued');
              }
              if (label === 'rotating') {
                return item.ai_started_at ? t('ai.rotating') : t('ai.rotateQueued');
              }
              return label === 'analyzing' && item.ai_started_at
                ? t('ai.analyzingElapsed', { elapsed: formatAnalyzingElapsed(item.ai_started_at) })
                : t('ai.queued');
            })()}
          </span>
          {onCancelAnalysis && (
            <Button
              size="sm"
              variant="secondary"
              className="h-7 text-xs"
              onClick={(e) => {
                e.stopPropagation();
                onCancelAnalysis(item.id);
              }}
            >
              <X className="h-3 w-3 mr-1" />
              {tc('cancel')}
            </Button>
          )}
        </div>
      )}
      {isError && (
        <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-2 p-2">
          <AlertCircle className="h-6 w-6 text-red-400" />
          <span className="text-white text-xs font-medium text-center">
            {isBackgroundRemovalKind
              ? t('ai.backgroundRemovalFailed')
              : isRotateKind
                ? t('ai.rotateFailed')
                : t('ai.analysisFailed')}
          </span>
          {!isImageOpKind && !small && (
            <AnalysisFailureReason
              code={item.ai_error_code}
              params={item.ai_error_params}
              className="text-white/70 text-[10px] text-center line-clamp-2 px-1"
            />
          )}
          <div className="flex gap-1.5">
            {(() => {
              // No retry for a failed rotation: the direction the user
              // picked is not recorded anywhere, so a one-click retry would
              // have to guess it and could turn the image the wrong way.
              // They re-select and rotate again from the bulk toolbar.
              const retry = isRotateKind
                ? undefined
                : isBackgroundRemovalKind
                  ? onRetryBackgroundRemoval
                  : onRetry;
              if (!retry) return null;
              return (
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    retry(item.id);
                  }}
                >
                  <RefreshCw className="h-3 w-3 mr-1" />
                  {tc('retry')}
                </Button>
              );
            })()}
            {onDismissError && (
              <Button
                size="sm"
                variant="secondary"
                className="h-7 w-7 p-0"
                title={t('ai.dismiss')}
                aria-label={t('ai.dismiss')}
                onClick={(e) => {
                  e.stopPropagation();
                  onDismissError(item.id);
                }}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ItemCard(props: ItemViewProps) {
  const { item, selected, onClick, userTimezone } = props;
  const typeLabel = useTypeLabel();
  const t = useTranslations('wardrobe');
  const clothingColors = useClothingColors();
  const subtypeLabel = useSubtypeLabel();
  const primaryColor = item.primary_color ? normalizeColor(item.primary_color) : null;
  const colorName = clothingColors.find((c) => c.value === primaryColor)?.name ?? item.primary_color;

  return (
    <Card
      className={`group overflow-hidden cursor-pointer transition-all ${
        selected ? 'ring-2 ring-primary shadow-md' : 'hover:shadow-md'
      }`}
      onClick={onClick}
    >
      <ItemPhoto
        {...props}
        sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 20vw"
      />
      <CardContent className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="font-medium text-sm line-clamp-2 break-words">
              {item.name || typeLabel(item.type)}
            </p>
            <p className="text-xs text-muted-foreground capitalize">
              {typeLabel(item.type)}
              {item.subtype && ` • ${subtypeLabel(item.subtype)}`}
              {item.tags?.logprobs_confidence != null && ` · ${t('ai.confident', { percent: Math.round(item.tags.logprobs_confidence * 100) })}`}
            </p>
          </div>
          {item.primary_color && (
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="w-4 h-4 rounded-full border shrink-0"
                    style={{ backgroundColor: colorSwatch(item.primary_color) }}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  <p>{colorName}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
        {item.last_worn_at ? (
          <p className={`text-xs mt-1 ${getWornAgoColorClass(item.last_worn_at, userTimezone)}`}>
            {formatWornAgo(item.last_worn_at, userTimezone, t)}
          </p>
        ) : item.wear_count > 0 ? (
          <p className="text-xs text-muted-foreground mt-1">
            {t('wearCount', { count: item.wear_count })}
          </p>
        ) : null}
        {item.ai_confidence !== undefined && item.ai_confidence > 0 && item.status === 'ready' && (
          <p className="text-xs text-muted-foreground mt-1">
            {t('ai.completeness', { percent: Math.round(item.ai_confidence * 100) })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function ItemCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <Skeleton className="aspect-square" />
      <CardContent className="p-3">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2 mt-1" />
      </CardContent>
    </Card>
  );
}
