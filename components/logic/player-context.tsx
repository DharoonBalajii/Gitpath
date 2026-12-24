'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';

/** A step of the lesson's example that someone wants to see */
interface Wanted {
  sample: number;
  step: number;
  /** Goes up each time, so that asking for the same step twice works */
  request: number;
}

interface Player {
  wanted: Wanted | null;
  show: (sample: number, step: number) => void;
}

const PlayerContext = createContext<Player | null>(null);

/** Lets the quiz further down a page point at a step in the player further up. */
export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [wanted, setWanted] = useState<Wanted | null>(null);
  const show = useCallback(
    (sample: number, step: number) => setWanted((last) => ({ sample, step, request: (last?.request ?? 0) + 1 })),
    [],
  );
  const player = useMemo(() => ({ wanted, show }), [wanted, show]);
  return <PlayerContext.Provider value={player}>{children}</PlayerContext.Provider>;
}

/** Null on pages without a player */
export const usePlayer = () => useContext(PlayerContext);
