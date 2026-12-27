import type { Onset } from './contract.ts';
import type { Novelty } from './novelty.ts';
import { quantile } from './numeric.ts';

/** An onset reduced to what rhythm analysis needs; everything but the time is 0..1. */
export interface Accent {
  time: number;
  weight: number;
  kick: number;
  snare: number;
}

export const SLOTS_PER_BEAT = 4;
/** Trust in accents on the beat and one, two and three quarters after it; swing displaces the odd ones. */
export const SLOT_WEIGHTS = [1, 0.15, 0.5, 0.15];
const SEARCH_FRAMES = 4;

export function toAccents(onsets: Onset[], { low, snare, hopSec }: Novelty): Accent[] {
  const kicks = heightsAt(low, onsets, hopSec);
  const snares = heightsAt(snare, onsets, hopSec);
  return onsets.map(({ time, strength }, i) => ({
    time,
    weight: strength * (0.5 + 0.5 * Math.max(kicks[i], snares[i])),
    kick: kicks[i],
    snare: snares[i],
  }));
}

function heightsAt(curve: Float32Array, onsets: Onset[], hopSec: number): number[] {
  const heights = onsets.map(({ time }) => {
    const frame = Math.round(time / hopSec);
    return Math.max(0, ...curve.subarray(Math.max(0, frame - SEARCH_FRAMES), frame + SEARCH_FRAMES + 1));
  });
  const full = quantile(heights, 0.95) || 1;
  return heights.map((height) => Math.min(1, height / full));
}

/** Index of the first accent at or after `time`. */
export function firstAt(accents: Accent[], time: number): number {
  let low = 0;
  let high = accents.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (accents[middle].time < time) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Visits the accents from one beat to the next with the quarter beat slot each one is closest to. */
export function visitSlots(
  accents: Accent[],
  beat: number,
  next: number,
  visit: (accent: Accent, slot: number, distance: number) => void,
): void {
  const step = (next - beat) / SLOTS_PER_BEAT;
  for (let i = firstAt(accents, beat - step / 2); i < accents.length && accents[i].time < next - step / 2; i++) {
    const slot = Math.min(SLOTS_PER_BEAT - 1, Math.max(0, Math.round((accents[i].time - beat) / step)));
    visit(accents[i], slot, accents[i].time - beat - slot * step);
  }
}
