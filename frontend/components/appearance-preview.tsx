import { cn } from '@/lib/utils';
import type { Layout } from '@/lib/themes';

// Small pictures of the app for the appearance settings. They are drawn at the size of a phone and
// scaled down, in the colours, font and corners in use, so that each one shows what a tap would give.

const PHONE_WIDTH = 372;

const SHADE = { fill: '#000', fillOpacity: 0.24 };
const SEAM = { fill: 'none', stroke: '#000', strokeOpacity: 0.28, strokeWidth: 1.2, strokeLinecap: 'round' } as const;

const GARMENTS = {
  coat: {
    color: '#b88a5c',
    shape: 'M37 8h26l18 9c8 20 11 44 12 66l-12 3-6-34 4 62H21l4-62-6 34-12-3C8 61 11 37 19 17Z',
    shade: 'M37 8 50 46 63 8l7 4-8 24-12 18-12-18-8-24ZM24 66h52v7H24Z',
    seam: 'M50 54v59M25 72h50',
  },
  sweater: {
    color: '#8f2f47',
    shape: 'M36 17c8 7 20 7 28 0l18 8c8 18 12 42 14 65l-13 4-8-37 2 47H23l2-47-8 37-13-4C6 67 10 43 18 25Z',
    shade: 'M36 17c8 7 20 7 28 0l-3-5c-6 5-16 5-22 0ZM23 97h54v8H23ZM4 85l13 4-1 6-13-4ZM96 85l-13 4 1 6 13-4Z',
    seam: 'M36 36v58M43 38v56M50 38v56M57 38v56M64 36v58',
  },
  skirt: {
    color: '#4c5a4a',
    shape: 'M33 16h34l21 80q-38 13-76 0Z',
    shade: 'M33 16h34l2 8H31Z',
    seam: 'M40 26 30 99M47 26l-4 75M53 26l4 75M60 26l10 73',
  },
  boots: {
    color: '#5b3a29',
    shape: 'M30 10h32l1 58c8 14 28 12 30 30v6H30Z',
    shade: 'M29 102h65v7H54l-3-3-3 6H29ZM30 10h32v8H30Z',
    seam: 'M54 24v42',
  },
  cardigan: {
    color: '#7d8fa6',
    shape: 'M36 16h28l18 9c8 18 11 42 12 64l-12 3-7-34 2 42H23l2-42-7 34-12-3C7 67 10 43 18 25Z',
    shade: 'm36 16 14 10 14-10 3 5-17 14-17-14ZM23 93h54v8H23Z',
    seam: 'M50 34v59M31 66h12M57 66h12',
  },
  jeans: {
    color: '#46628a',
    shape: 'M28 10h44l8 104H57L50 46l-7 68H20Z',
    shade: 'M28 10h44l.8 9H27.2Z',
    seam: 'M50 19v26M30 24q2 12 12 11M70 24q-2 12-12 11M26 60l-4 48M74 60l4 48',
  },
} as const;

type GarmentName = keyof typeof GARMENTS;

const LOOK: GarmentName[] = ['coat', 'sweater', 'skirt', 'boots'];
const CLOSET: GarmentName[] = ['coat', 'sweater', 'skirt', 'boots', 'cardigan', 'jeans'];

function Garment({ name, className }: { name: GarmentName; className?: string }) {
  const { color, shape, shade, seam } = GARMENTS[name];
  return (
    <svg viewBox="0 0 100 120" className={cn('block h-full w-full', className)}>
      <path d={shape} fill={color} />
      <path d={shade} {...SHADE} />
      <path d={seam} {...SEAM} />
    </svg>
  );
}

const Bar = ({ className }: { className?: string }) => (
  <span className={cn('block h-3 rounded-full bg-muted-foreground/40', className)} />
);

const Title = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={cn('block font-heading text-[34px] font-bold leading-tight text-heading', className)}>
    {children}
  </span>
);

const Hanging = ({ name, className }: { name: GarmentName; className?: string }) => (
  <span className={cn('block', className)}>
    <svg viewBox="0 0 64 40" className="mx-auto block w-14 text-foreground/70" fill="none" stroke="currentColor" strokeWidth={2.5}>
      <path d="M32 24v-5c6-2 7-12 0-13-4 0-6 3-6 6M32 24 6 38h52Z" />
    </svg>
    <Garment name={name} className="-mt-4 h-auto" />
  </span>
);

interface SampleText {
  look: string;
  day: string;
  closet: string;
}

type Sketch = (props: { text: SampleText }) => React.ReactElement;

const HOME_SKETCHES: Record<Layout['home'], Sketch> = {
  cards: ({ text }) => (
    <span className="block space-y-4 p-5">
      <Title>{text.day}</Title>
      <span className="flex items-center gap-4 rounded-lg border bg-card p-4">
        <span className="text-3xl font-bold">6°</span>
        <Bar className="w-40" />
      </span>
      <span className="block rounded-lg border bg-card p-4">
        <span className="block font-heading text-2xl font-bold">{text.look}</span>
        <span className="my-3 grid grid-cols-2 gap-2">
          {LOOK.map((name) => (
            <span key={name} className="block h-32 rounded-md bg-muted p-2">
              <Garment name={name} />
            </span>
          ))}
        </span>
        <span className="flex gap-2">
          <span className="h-12 flex-1 rounded-md bg-primary" />
          <span className="h-12 flex-1 rounded-md border" />
        </span>
      </span>
    </span>
  ),
  magazine: ({ text }) => (
    <span className="block pt-3">
      <Title className="px-5 pb-4 text-5xl">{text.look}</Title>
      <span className="magazine-frame grid h-[430px] grid-cols-2 gap-2 bg-primary p-4">
        {LOOK.map((name) => (
          <Garment key={name} name={name} className="min-h-0" />
        ))}
      </span>
      <span className="block space-y-3 px-5 pt-6">
        <Bar />
        <Bar className="w-2/3" />
        <span className="block h-1 w-28 bg-primary" />
      </span>
    </span>
  ),
  boutique: ({ text }) => (
    <span className="block pt-6 text-center">
      <Title>{text.look}</Title>
      <Bar className="mx-auto mt-3 w-40" />
      <span className="relative mt-6 block">
        <span className="brass-rail absolute inset-x-0 top-4" />
        <span className="flex justify-center">
          <Hanging name="coat" className="w-[38%]" />
          <Hanging name="sweater" className="-mx-5 w-[38%]" />
          <Hanging name="skirt" className="w-[34%]" />
        </span>
      </span>
      <span className="relative mt-24 block h-28">
        <span className="wood-floor absolute inset-0" />
        <Garment name="boots" className="absolute -top-14 left-[36%] h-32 w-28" />
      </span>
      <span className="mt-5 flex justify-center gap-3">
        <span className="h-12 w-28 rounded-md border bg-card" />
        <span className="h-12 w-36 rounded-md bg-primary" />
      </span>
    </span>
  ),
  stack: ({ text }) => (
    <span className="block p-5">
      <Title>{text.look}</Title>
      <span className="relative mt-5 block h-[500px]">
        <span className="absolute inset-0 translate-y-3 scale-95 rounded-[calc(var(--radius)*1.25)] border bg-card shadow-xl" />
        <span className="absolute inset-0 grid grid-cols-2 gap-2 rounded-[calc(var(--radius)*1.25)] border bg-card p-5 shadow-xl">
          {LOOK.map((name) => (
            <Garment key={name} name={name} className="min-h-0" />
          ))}
        </span>
      </span>
      <span className="mt-8 flex justify-center gap-5">
        <span className="h-16 w-16 rounded-control border bg-card" />
        <span className="h-16 w-16 rounded-control bg-primary" />
      </span>
    </span>
  ),
  plan: ({ text }) => (
    <span className="block space-y-3 p-4">
      <Title className="text-[28px]">{text.day}</Title>
      <span className="flex justify-between rounded-lg border bg-card p-4 text-xl font-bold">
        {[4, 5, 6, 6, 3].map((degrees, index) => (
          <span key={index}>{degrees}°</span>
        ))}
      </span>
      <span className="block divide-y rounded-lg border bg-card px-4">
        {LOOK.map((name) => (
          <span key={name} className="flex items-center gap-4 py-2">
            <span className="h-14 w-14 rounded-md bg-accent p-1">
              <Garment name={name} />
            </span>
            <Bar className="flex-1" />
            <span className="h-3 w-14 rounded-full bg-primary" />
          </span>
        ))}
      </span>
      <span className="block h-12 rounded-md bg-primary" />
      <span className="grid grid-cols-2 gap-3">
        {(['cardigan', 'jeans'] as const).map((name) => (
          <span key={name} className="block h-40 rounded-lg border bg-card p-4">
            <Garment name={name} />
          </span>
        ))}
      </span>
    </span>
  ),
  mosaic: ({ text }) => (
    <span className="block p-4 pt-8">
      <Title className="font-normal">{text.day}</Title>
      <span className="mt-5 flex gap-2">
        <span className="flex flex-1 flex-col gap-2">
          <span className="mosaic-sky flex h-44 flex-col rounded-lg p-4 font-heading text-4xl text-white">6°</span>
          <Tile garments={['cardigan']} className="h-40" />
          <span className="z-[1] -mr-8 -mt-8 flex h-16 items-center rounded-lg border-2 border-background bg-accent px-3">
            <Bar className="w-20" />
          </span>
          <Tile garments={['jeans']} className="h-56" />
        </span>
        <span className="mt-3 flex flex-1 flex-col gap-2">
          <Tile garments={['sweater', 'skirt', 'boots']} className="h-80" caption />
          <Tile garments={['coat']} className="h-56" caption />
        </span>
        <span className="-mt-2 flex flex-1 flex-col gap-2">
          <Tile garments={['coat']} className="h-56" caption />
          <Tile garments={['cardigan', 'jeans']} className="h-52" />
          <Tile garments={['boots']} className="h-28" />
        </span>
      </span>
    </span>
  ),
};

const Tile = ({ garments, className, caption }: { garments: GarmentName[]; className?: string; caption?: boolean }) => (
  <span className={cn('relative flex flex-col gap-2 overflow-hidden rounded-lg bg-muted p-2', className)}>
    {garments.map((name) => (
      <Garment key={name} name={name} className="h-0 min-h-0 flex-1" />
    ))}
    {caption && (
      <span className="mosaic-caption -mx-2 -mb-2 flex h-14 shrink-0 items-center px-3">
        <span className="h-3 w-16 rounded-full bg-white" />
      </span>
    )}
  </span>
);

const CLOSET_SKETCHES: Record<Layout['closet'], () => React.ReactElement> = {
  cards: () => (
    <span className="grid grid-cols-2 gap-4 px-5">
      {CLOSET.map((name) => (
        <span key={name} className="block overflow-hidden rounded-lg border bg-card">
          <span className="block h-36 bg-muted p-3">
            <Garment name={name} />
          </span>
          <Bar className="m-4 w-2/3" />
        </span>
      ))}
    </span>
  ),
  large: () => (
    <span className="magazine-tiles grid grid-cols-2">
      {CLOSET.map((name, index) => (
        <span key={name} className={cn('block h-44 rounded-lg bg-card p-4', index === 0 && 'col-span-2 h-72')}>
          <Garment name={name} />
        </span>
      ))}
    </span>
  ),
  rail: () => (
    <span className="block space-y-8">
      {[CLOSET.slice(0, 3), CLOSET.slice(3).reverse()].map((garments) => (
        <span key={garments[0]} className="relative block">
          <span className="brass-rail absolute inset-x-0 top-4" />
          <span className="flex justify-around px-3">
            {garments.map((name) => (
              <Hanging key={name} name={name} className="w-[30%]" />
            ))}
          </span>
        </span>
      ))}
    </span>
  ),
  grid: () => (
    <span className="grid grid-cols-3 gap-2.5 px-5">
      {[...CLOSET, ...CLOSET.slice(0, 3).reverse()].map((name, index) => (
        <span key={index} className="block aspect-[3/4] rounded-lg bg-card p-2">
          <Garment name={name} />
        </span>
      ))}
    </span>
  ),
  gallery: () => (
    <span className="grid grid-cols-3 gap-2.5 px-4">
      {[...CLOSET, ...CLOSET.slice(0, 3).reverse()].map((name, index) => (
        <span key={index} className="block overflow-hidden rounded-lg bg-card">
          <span className="block h-32 bg-muted p-2">
            <Garment name={name} />
          </span>
          <span className="flex items-center justify-between p-2.5">
            <Bar className="w-12" />
            <span className={cn('h-3.5 w-3.5 rounded-full border-2 border-primary', index % 4 === 0 && 'bg-primary')} />
          </span>
        </span>
      ))}
    </span>
  ),
  list: () => (
    <span className="mx-4 block divide-y rounded-lg border bg-card px-4">
      {[...CLOSET, ...CLOSET.slice(0, 2)].map((name, index) => (
        <span key={index} className="flex items-center gap-4 py-2">
          <span className="h-12 w-12 rounded-md bg-accent p-1">
            <Garment name={name} />
          </span>
          <Bar className="w-1/2" />
        </span>
      ))}
    </span>
  ),
};

const NAVIGATION_ENTRIES = [0, 1, 2, 3];

const NAVIGATION_SKETCHES: Record<Layout['navigation'], () => React.ReactElement> = {
  tabs: () => (
    <span className="absolute inset-x-0 bottom-0 flex h-20 items-center justify-around border-t bg-background">
      {NAVIGATION_ENTRIES.map((entry) => (
        <span key={entry} className={cn('h-7 w-7 rounded-md', entry === 0 ? 'bg-primary' : 'bg-muted-foreground/40')} />
      ))}
    </span>
  ),
  text: () => (
    <span className="flex gap-6 px-5 pt-6">
      {NAVIGATION_ENTRIES.map((entry) => (
        <span key={entry} className={cn('border-b-4 pb-3', entry === 0 ? 'border-primary' : 'border-transparent')}>
          <Bar className="w-14" />
        </span>
      ))}
    </span>
  ),
  pill: () => (
    <span className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-1 rounded-control bg-foreground p-1.5">
      {NAVIGATION_ENTRIES.map((entry) => (
        <span key={entry} className={cn('flex h-12 w-14 items-center justify-center rounded-lg', entry === 0 && 'bg-primary')}>
          <span className={cn('h-5 w-5 rounded-sm', entry === 0 ? 'bg-primary-foreground' : 'bg-background')} />
        </span>
      ))}
    </span>
  ),
  profile: () => (
    <span className="absolute inset-x-0 bottom-0 flex h-20 items-center justify-around border-t bg-card">
      {NAVIGATION_ENTRIES.map((entry) => (
        <span key={entry} className="relative flex h-full w-14 items-center justify-center">
          {entry === 0 && <span className="absolute inset-x-1 top-0 h-1 bg-primary" />}
          <span className={cn('h-7 w-7 rounded-full border-[3px]', entry === 0 ? 'border-primary bg-primary' : 'border-muted-foreground/60')} />
        </span>
      ))}
    </span>
  ),
  thumb: () => (
    <span className="absolute bottom-5 right-5 flex h-16 w-16 flex-col items-center justify-center gap-2 rounded-control bg-foreground">
      <span className="h-1 w-6 bg-background" />
      <span className="h-1 w-6 bg-background" />
    </span>
  ),
};

/** One page of the app as a picture, `width` pixels wide. Without `navigation` it shows the page alone. */
export function AppearancePreview({
  page,
  navigation,
  text,
  width,
  height,
}: {
  page: { home: Layout['home'] } | { closet: Layout['closet'] };
  navigation?: Layout['navigation'];
  text: SampleText;
  width: number;
  height: number;
}) {
  const scale = width / PHONE_WIDTH;
  const Navigation = navigation && NAVIGATION_SKETCHES[navigation];
  const Home = 'home' in page ? HOME_SKETCHES[page.home] : null;
  const Closet = 'closet' in page ? CLOSET_SKETCHES[page.closet] : null;
  return (
    <span className="pointer-events-none block overflow-hidden" style={{ width, height }} aria-hidden="true">
      <span
        className="relative block origin-top-left overflow-hidden bg-background text-left text-foreground"
        style={{ width: PHONE_WIDTH, height: height / scale, transform: `scale(${scale})` }}
        dir="ltr"
      >
        {navigation === 'text' && Navigation && <Navigation />}
        {Home && <Home text={text} />}
        {Closet && (
          <>
            <Title className="p-5">{text.closet}</Title>
            <Closet />
          </>
        )}
        {navigation !== 'text' && Navigation && <Navigation />}
      </span>
    </span>
  );
}
