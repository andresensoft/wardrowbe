'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { useDescribeError } from '@/lib/errors';
import { STYLE_SCORE } from '@/lib/generated/scales';
import { usePreferences, useUpdatePreferences } from '@/lib/hooks/use-preferences';
import { DEFAULT_STYLE_PROFILE } from '@/lib/preferences';
import type { StyleProfile } from '@/lib/types';

const STYLES = ['casual', 'formal', 'sporty', 'minimalist', 'bold'] as const satisfies readonly (keyof StyleProfile)[];

/** How much each style counts in suggestions. A value is saved as soon as its slider is let go. */
export function StyleProfileSettings() {
  const t = useTranslations('settings.styleProfile');
  const tStyles = useTranslations('constants.styles');
  const describeError = useDescribeError();
  const { data: preferences, isLoading } = usePreferences();
  const update = useUpdatePreferences();
  // What was moved here, over what is stored.
  const [moved, setMoved] = useState<Partial<StyleProfile>>({});

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  const stored = { ...DEFAULT_STYLE_PROFILE, ...preferences?.style_profile };
  const profile = { ...stored, ...moved };

  const save = async (style: keyof StyleProfile, value: number) => {
    try {
      await update.mutateAsync({ style_profile: { ...profile, [style]: value } });
    } catch (error) {
      setMoved(({ [style]: _, ...others }) => others);
      toast.error(describeError(error, t('saveError')));
    }
  };

  return (
    <Card>
      <CardContent className="space-y-8 pt-8">
        {STYLES.map((style) => (
          <div key={style} className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span id={`style-${style}`}>{tStyles(style)}</span>
              <span className="text-sm tabular-nums text-muted-foreground">{profile[style]}%</span>
            </div>
            <Slider
              aria-labelledby={`style-${style}`}
              value={[profile[style]]}
              onValueChange={([value]) => setMoved((all) => ({ ...all, [style]: value }))}
              onValueCommit={([value]) => void save(style, value)}
              min={STYLE_SCORE.min}
              max={STYLE_SCORE.max}
              step={10}
            />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
