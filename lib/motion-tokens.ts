/**
 * Shared motion values.
 *
 * Components import these instead of writing their own numbers, so everything
 * in the app moves with the same weight. CSS animations use the matching
 * `--ease-out` / `--ease-in-out` variables in globals.css.
 */

type Bezier = [number, number, number, number];

export const motionTokens = {
  duration: {
    fast: 0.16,
    normal: 0.28,
    slow: 0.6,
    /** A line drawing itself */
    draw: 1.2,
  },
  easing: {
    out: [0.16, 1, 0.3, 1] as Bezier,
    inOut: [0.65, 0, 0.35, 1] as Bezier,
  },
  distance: { sm: 8, md: 16, lg: 28 },
  /** Gap between items in a staggered list, in seconds */
  stagger: 0.06,
};

export const springs = {
  /** Controls: indicators, toggles, presses */
  snappy: { type: 'spring' as const, stiffness: 480, damping: 36 },
  /** Panels and cards */
  gentle: { type: 'spring' as const, stiffness: 220, damping: 26 },
  /** Rewards only: stops popping in, badges, the "You are here" tag */
  bouncy: { type: 'spring' as const, stiffness: 420, damping: 18 },
};
