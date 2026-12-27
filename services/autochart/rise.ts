import { clamp } from './numeric.ts';
import { LOW_TOP_HZ } from './novelty.ts';
import { expand } from './spectrogram.ts';
import type { BandSpectrogram } from './spectrogram.ts';

/** What an attack added to the spectrum, in magnitude per band. */
export interface Rise {
  before: Float32Array;
  amount: Float32Array;
  total: number;
}

/** The 43 ms analysis window needs this distance to see only one side of an attack. */
const BEFORE_SEC = 0.025;
const AFTER_FROM_SEC = 0.01;
const AFTER_TO_SEC = 0.045;
const MID_TOP_HZ = 2500;

export function measureRise({ bands, data, frames, hopSec }: BandSpectrogram, time: number): Rise {
  const frameAt = (t: number): number => clamp(Math.round(t / hopSec), 0, frames - 1);
  const beforeFrame = frameAt(time - BEFORE_SEC);
  const from = frameAt(time + AFTER_FROM_SEC);
  const to = frameAt(time + AFTER_TO_SEC);
  const rise: Rise = { before: new Float32Array(bands), amount: new Float32Array(bands), total: 0 };
  for (let b = 0; b < bands; b++) {
    let peak = 0;
    for (let f = from; f <= to; f++) peak = Math.max(peak, data[f * bands + b]);
    rise.before[b] = expand(data[beforeFrame * bands + b]);
    rise.amount[b] = Math.max(0, expand(peak) - rise.before[b]);
    rise.total += rise.amount[b];
  }
  return rise;
}

export function bandShares({ bank }: BandSpectrogram, { amount, total }: Rise): { low: number; mid: number; high: number } {
  if (total <= 0) return { low: 1 / 3, mid: 1 / 3, high: 1 / 3 };
  const shares = { low: 0, mid: 0, high: 0 };
  amount.forEach((value, b) => {
    const hz = bank.centers[b];
    shares[hz < LOW_TOP_HZ ? 'low' : hz < MID_TOP_HZ ? 'mid' : 'high'] += value / total;
  });
  return shares;
}

/** Mean band index of the rise; bands are log spaced, so this is a pitch-like scale. */
export function brightness({ amount, total }: Rise): number {
  return total > 0 ? amount.reduce((sum, value, b) => sum + b * value, 0) / total : 0;
}
