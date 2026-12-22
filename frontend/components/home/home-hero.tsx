'use client';

import { BoutiqueHome } from '@/components/home/boutique-home';
import { LooksSkeleton } from '@/components/home/look-parts';
import { MagazineHome } from '@/components/home/magazine-home';
import { MosaicHome } from '@/components/home/mosaic-home';
import { PlanHome } from '@/components/home/plan-home';
import { StackHome } from '@/components/home/stack-home';
import { useHomeLooks, type HomeLooks } from '@/lib/hooks/use-home-looks';
import type { Layout } from '@/lib/themes';

export type HeroView = Exclude<Layout['home'], 'cards'>;

const HERO_VIEWS: Record<HeroView, (props: { looks: HomeLooks }) => React.ReactElement> = {
  magazine: MagazineHome,
  boutique: BoutiqueHome,
  stack: StackHome,
  plan: PlanHome,
  mosaic: MosaicHome,
};

/** The top of the home page in every layout but the classic cards. */
export function HomeHero({ view }: { view: HeroView }) {
  const looks = useHomeLooks();
  if (looks.isLoading) return <LooksSkeleton />;
  const View = HERO_VIEWS[view];
  return <View looks={looks} />;
}
