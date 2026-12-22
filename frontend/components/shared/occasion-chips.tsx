'use client';

import React from 'react';
import {
  Briefcase,
  Dumbbell,
  GlassWater,
  Heart,
  Shirt,
  Tag,
  TreePine,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { useOccasionOptions } from '@/lib/hooks/use-translated-constants';
import type { FeaturedOccasion } from '@/lib/types';

const OCCASION_ICONS: Record<FeaturedOccasion, React.ReactNode> = {
  casual: <Shirt className="h-4 w-4" />,
  office: <Briefcase className="h-4 w-4" />,
  formal: <GlassWater className="h-4 w-4" />,
  date: <Heart className="h-4 w-4" />,
  sporty: <Dumbbell className="h-4 w-4" />,
  outdoor: <TreePine className="h-4 w-4" />,
};

function iconFor(value: string) {
  return value in OCCASION_ICONS ? (
    OCCASION_ICONS[value as FeaturedOccasion]
  ) : (
    <Tag className="h-4 w-4" />
  );
}

interface OccasionChipsProps {
  selected: string | null;
  onSelect: (occasion: string) => void;
  extraOccasions?: readonly (string | null | undefined)[];
}

export function OccasionChips({ selected, onSelect, extraOccasions = [] }: OccasionChipsProps) {
  const occasions = useOccasionOptions([...extraOccasions, selected]);
  return (
    <div className="flex flex-wrap gap-2">
      {occasions.map((occasion) => (
        <button
          key={occasion.value}
          type="button"
          onClick={() => onSelect(occasion.value)}
          data-selected={selected === occasion.value}
          className={cn(
            'inline-flex items-center gap-2 px-4 py-2.5 rounded-pill border-2 transition-all',
            'border-muted bg-background',
            'hover:border-primary/50 hover:bg-accent',
            'data-[selected=true]:border-primary data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground',
            'focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary/50'
          )}
        >
          {iconFor(occasion.value)}
          <span className="text-sm font-medium">{occasion.label}</span>
        </button>
      ))}
    </div>
  );
}
