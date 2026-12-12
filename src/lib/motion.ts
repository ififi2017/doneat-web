import { prefersReducedMotion as reducedMotion } from "svelte/motion";

/**
 * The Fill motion table: the durations and curves DoneAt 4.0 uses on iPhone,
 * restated for the web. Times are in seconds; curves are CSS cubic-béziers.
 */
export const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
export const POUR = "cubic-bezier(0.4, 0, 0.2, 1)";
export const SMOOTH = "cubic-bezier(0.25, 0.1, 0.25, 1)";
export const EASE_IN_OUT = "cubic-bezier(0.42, 0, 0.58, 1)";

export const TICK = 0.16; // the level creeping each second, linear
export const PHASE = 0.28; // the level moving to a new height
export const HANDOFF = 0.45; // overtime pouring in from the top, or leaving
export const LEAD_IN = 0.18; // before the first pour starts
export const SURGE = 0.95; // the day filling to the top
export const SURGE_LEAD_IN = 0.05;
export const ROW_STEP = 0.045; // per 44 px row above the water

/** How long the first pour takes for a rise of `distance` (0–1 of the screen). */
export const pourDuration = (distance: number) => Math.min(1, 0.45 + 0.55 * distance);

/** One level change: how the water and everything riding it moves. */
export interface LevelMotion {
  duration: number;
  ease: string;
  delay: number;
}

export const STILL: LevelMotion = { duration: 0, ease: "linear", delay: 0 };

/**
 * When, as a fraction of its duration, the pour (0.4, 0, 0.2, 1) passes a
 * fraction of its own rise: when the rising water reaches a point.
 */
export function pourTimeAt(fraction: number): number {
  if (fraction <= 0) return 0;
  if (fraction >= 1) return 1;
  // Bézier axes with control points p1, p2 (the ends are 0 and 1).
  const axis = (t: number, p1: number, p2: number) => 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (axis(mid, 0, 1) < fraction) lo = mid;
    else hi = mid;
  }
  return axis(lo, 0.4, 0.2);
}

export function prefersReducedMotion(): boolean {
  return reducedMotion.current;
}
