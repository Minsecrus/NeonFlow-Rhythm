import type { BandSpectrogram } from './spectrogram.ts';

/** How much the sound rises at each frame. */
export interface Novelty {
  hopSec: number;
  total: Float32Array;
  /** Bass range only: kicks. */
  low: Float32Array;
  /** Range where snares and claps are loudest. */
  snare: Float32Array;
}

export const LOW_TOP_HZ = 200;
const SNARE_FROM_HZ = 700;
const SNARE_TO_HZ = 4500;
/** Only a few bands lie below LOW_TOP_HZ, so bass attacks need extra weight. */
const LOW_WEIGHT = 2;
/** A frame is compared with the one this many frames earlier. */
const FLUX_LAG = 3;
/**
 * Only a few cycles of a bass note fit into one window, so its measured level ripples.
 * Low bands therefore have to rise above the loudest of several earlier frames.
 */
const RIPPLE_TOP_HZ = 300;
const RIPPLE_FRAMES = 6;

export function computeNovelty(spec: BandSpectrogram): Novelty {
  const curve = (): Float32Array => new Float32Array(spec.frames);
  const novelty: Novelty = { hopSec: spec.hopSec, total: curve(), low: curve(), snare: curve() };
  for (let band = 0; band < spec.bands; band++) {
    const hz = spec.bank.centers[band];
    const isLow = hz < LOW_TOP_HZ;
    const isSnare = hz >= SNARE_FROM_HZ && hz < SNARE_TO_HZ;
    const weight = (isLow ? LOW_WEIGHT : 1) / spec.bands;
    for (let frame = FLUX_LAG; frame < spec.frames; frame++) {
      const rise = spec.data[frame * spec.bands + band] - levelBefore(spec, frame, band, hz < RIPPLE_TOP_HZ);
      if (rise <= 0) continue;
      novelty.total[frame] += weight * rise;
      if (isLow) novelty.low[frame] += rise;
      if (isSnare) novelty.snare[frame] += rise;
    }
  }
  return novelty;
}

/** Counts the neighbouring bands as well (SuperFlux), so vibrato moving between bands is no attack. */
function levelBefore({ data, bands }: BandSpectrogram, frame: number, band: number, ripples: boolean): number {
  const last = frame - FLUX_LAG;
  const left = band > 0 ? -1 : 0;
  const right = band + 1 < bands ? 1 : 0;
  let level = 0;
  for (let f = ripples ? Math.max(0, last - RIPPLE_FRAMES) : last; f <= last; f++) {
    const at = f * bands + band;
    level = Math.max(level, data[at + left], data[at], data[at + right]);
  }
  return level;
}
