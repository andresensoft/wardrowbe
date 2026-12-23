'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import {
  SCENE_COUNT,
  assignTiles,
  sceneAt,
  shapeOf,
  turned,
  type Field,
  type MosaicContents,
  type PlacedTile,
  type Shape,
} from '@/lib/mosaic';
import type { Layout } from '@/lib/themes';
import { cn } from '@/lib/utils';

const SCENE_SECONDS = 6;
/** The old face stays until the new one has faded in over it, see .mosaic-face-arriving in layouts.css. */
const LEAVE_MS = 1000;

/** Draws one tile: a button or link with `className` around what the content looks like in that shape. */
export type RenderTile = (key: string, shape: Shape, className: string) => React.ReactNode;

const place = ({ x, y, w, h }: Field) => ({ '--x': x, '--y': y, '--w': w, '--h': h }) as React.CSSProperties;

/** A tile that fades from one content to the next while it travels to its new place. */
function TravellingTile({ tile, render }: { tile: PlacedTile; render: RenderTile }) {
  const shape = shapeOf(tile.field);
  const id = `${tile.key} ${shape}`;
  const face = render(tile.key, shape, 'mosaic-face');
  const shown = useRef({ id, face });
  const [leaving, setLeaving] = useState<{ id: string; face: React.ReactNode } | null>(null);

  // Before the browser paints, or the tile would be empty for a frame.
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { id, face };
    if (before.id === id) return;
    setLeaving(before);
    const timer = setTimeout(() => setLeaving(null), LEAVE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new face of the same content is no change
  }, [id]);

  return (
    <div className="mosaic-tile" style={place(tile.field)}>
      {leaving && leaving.id !== id && (
        <div key={leaving.id} className="mosaic-face-leaving" aria-hidden="true" ref={makeInert}>
          {leaving.face}
        </div>
      )}
      <div key={id} className="mosaic-face-arriving">
        {face}
      </div>
    </div>
  );
}

// React 18 does not know the attribute.
function makeInert(element: HTMLElement | null) {
  element?.setAttribute('inert', '');
}

/** The boards of all scenes in one strip that runs from bottom to top without an end. */
function Stream({ scenes, render }: { scenes: PlacedTile[][]; render: RenderTile }) {
  const strip = scenes.map((tiles, index) => (
    <div key={index} className="mosaic-fields">
      {tiles.map(({ key, field }) => (
        <div key={key} className="mosaic-tile" style={place(field)}>
          {render(key, shapeOf(field), 'mosaic-face')}
        </div>
      ))}
    </div>
  ));
  return (
    <div className="mosaic-strip">
      {strip}
      <div aria-hidden="true" ref={makeInert}>
        {strip}
      </div>
    </div>
  );
}

/** The tiles of the mosaic home page, which rearrange themselves, stream by, or stand still. */
export function MosaicBoard({
  contents,
  motion,
  paused,
  render,
}: {
  contents: MosaicContents;
  motion: Layout['motion'];
  /** While something lies over the board. */
  paused: boolean;
  render: RenderTile;
}) {
  const [step, setStep] = useState(0);
  const isWide = useMediaQuery('(min-width: 1024px)');
  const prefersStill = useMediaQuery('(prefers-reduced-motion: reduce)');
  const movement = prefersStill ? 'still' : motion;
  const board = useRef<HTMLDivElement>(null);
  const held = useRef(false);

  const boardAt = useCallback(
    (at: number) => sceneAt(at, contents).map(({ key, field }) => ({ key, field: isWide ? turned(field) : field })),
    [contents, isWide],
  );

  useEffect(() => {
    if (movement !== 'shuffle' || paused) return;
    const timer = setInterval(() => {
      // Holds still under a finger, and while someone moves through the tiles with the keyboard.
      if (held.current || document.hidden || board.current?.querySelector(':focus-visible')) return;
      setStep((current) => current + 1);
    }, SCENE_SECONDS * 1000);
    return () => clearInterval(timer);
  }, [movement, paused]);

  useEffect(() => {
    const release = () => {
      held.current = false;
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
  }, []);

  const tiles = useMemo(() => boardAt(step), [boardAt, step]);
  const assigned = useRef<Record<string, number>>({});
  const ids = useMemo(() => assignTiles(assigned.current, tiles.map(({ key }) => key)), [tiles]);
  useEffect(() => {
    assigned.current = ids;
  }, [ids]);

  const scenes = useMemo(
    () => (movement === 'stream' ? Array.from({ length: SCENE_COUNT }, (_, at) => boardAt(at)) : []),
    [boardAt, movement],
  );

  return (
    <div
      ref={board}
      data-motion={movement}
      className={cn('mosaic', paused && 'mosaic-paused')}
      onPointerDown={() => {
        held.current = true;
      }}
    >
      {movement === 'stream' ? (
        <Stream scenes={scenes} render={render} />
      ) : (
        <div className="mosaic-fields">
          {[...tiles]
            .sort((a, b) => ids[a.key] - ids[b.key])
            .map((tile) => (
              <TravellingTile key={ids[tile.key]} tile={tile} render={render} />
            ))}
        </div>
      )}
    </div>
  );
}
