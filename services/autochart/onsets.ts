import { createPowerSpectrum, hannWindow } from './fft.ts';
import type { Novelty } from './novelty.ts';
import { movingAverage, parabolicOffset } from './numeric.ts';
import { windowedFrame } from './signal.ts';
import type { Signal } from './signal.ts';
import { bandMagnitude, compress, createFilterBank, powerOfTwoNear, windowGain } from './spectrogram.ts';

/** A detected attack; `salience` is its novelty above the surroundings. */
export interface Attack {
  time: number;
  salience: number;
}

const PEAK_RADIUS_SEC = 0.03;
const SURROUNDINGS_SEC = 0.1;
const MINIMUM_SALIENCE = 0.014;
const MINIMUM_GAP_SEC = 0.03;

/** The coarse peak precedes the attack because the window sees it before its centre does. */
const COARSE_LEAD_SEC = 0.006;
const FINE_HOP_SEC = 0.001;
const FINE_WINDOW_SEC = 0.006;
const FINE_BANDS_PER_OCTAVE = 3;
const FINE_LOWEST_HZ = 40;
const SEARCH_STEPS = 22;
/** Levels just before and just after a candidate instant are averaged over this many steps. */
const SPAN_STEPS = 10;
/** Share of the score lost at the edge of the search range. */
const DISTANCE_PENALTY = 0.3;

export function pickPeaks({ total, hopSec }: Novelty): Attack[] {
  const radius = Math.round(PEAK_RADIUS_SEC / hopSec);
  const surroundings = movingAverage(total, Math.round(SURROUNDINGS_SEC / hopSec));
  const peaks: Attack[] = [];
  for (let f = 1; f + 1 < total.length; f++) {
    const salience = total[f] - surroundings[f];
    if (salience < MINIMUM_SALIENCE || !isLocalMaximum(total, f, radius)) continue;
    peaks.push({ time: (f + parabolicOffset(total[f - 1], total[f], total[f + 1])) * hopSec, salience });
  }
  return peaks;
}

function isLocalMaximum(values: Float32Array, at: number, radius: number): boolean {
  for (let i = Math.max(0, at - radius); i <= Math.min(values.length - 1, at + radius); i++) {
    if (values[i] > values[at] || (values[i] === values[at] && i < at)) return false;
  }
  return true;
}

/**
 * Moves every attack to the steepest rise seen through a very short window.
 * The 43 ms detection window alone smears attacks by several milliseconds.
 */
export function refineAttacks(signal: Signal, peaks: Attack[]): Attack[] {
  const locate = createStepLocator(signal);
  const refined = peaks
    .map(({ time, salience }) => ({ time: Math.max(0, locate(time + COARSE_LEAD_SEC)), salience }))
    .sort((a, b) => a.time - b.time);
  return mergeClose(refined);
}

function mergeClose(attacks: Attack[]): Attack[] {
  const kept: Attack[] = [];
  for (const attack of attacks) {
    const last = kept[kept.length - 1];
    if (!last || attack.time - last.time >= MINIMUM_GAP_SEC) kept.push(attack);
    else if (attack.salience > last.salience) kept[kept.length - 1] = attack;
  }
  return kept;
}

function createStepLocator(signal: Signal): (time: number) => number {
  const levels = createLevelReader(signal);
  const score = new Float64Array(2 * SEARCH_STEPS + 1);
  return (time) => {
    levels.read(time);
    let best = 0;
    for (let i = 0; i < score.length; i++) {
      score[i] = levels.riseAt(i + SPAN_STEPS) * (1 - (DISTANCE_PENALTY * Math.abs(i - SEARCH_STEPS)) / SEARCH_STEPS);
      if (score[i] > score[best]) best = i;
    }
    const inside = best > 0 && best + 1 < score.length;
    const offset = inside ? parabolicOffset(score[best - 1], score[best], score[best + 1]) : 0;
    return time + (best + offset - SEARCH_STEPS) * FINE_HOP_SEC;
  };
}

/** Band levels in small steps around one moment. */
function createLevelReader(signal: Signal): { read(time: number): void; riseAt(step: number): number } {
  const size = powerOfTwoNear(FINE_WINDOW_SEC * signal.rate);
  const window = hannWindow(size);
  const gain = windowGain(window);
  const spectrum = createPowerSpectrum(size);
  const bank = createFilterBank(size, signal.rate, FINE_BANDS_PER_OCTAVE, FINE_LOWEST_HZ);
  const bands = bank.centers.length;
  const reach = SEARCH_STEPS + SPAN_STEPS;
  const steps = 2 * reach + 1;
  const frame = new Float32Array(size);
  const power = new Float32Array((size >> 1) + 1);
  /** Prefix sums over time, so the sum of any span is one subtraction. */
  const prefix = new Float64Array((steps + 1) * bands);
  const spanSum = (from: number, band: number): number =>
    prefix[(from + SPAN_STEPS) * bands + band] - prefix[from * bands + band];

  return {
    read(time) {
      for (let s = 0; s < steps; s++) {
        windowedFrame(signal, (time + (s - reach) * FINE_HOP_SEC) * signal.rate, window, frame);
        spectrum(frame, power);
        for (let b = 0; b < bands; b++) {
          prefix[(s + 1) * bands + b] = prefix[s * bands + b] + compress(bandMagnitude(bank, b, power, gain));
        }
      }
    },
    riseAt(step) {
      let sum = 0;
      for (let b = 0; b < bands; b++) sum += Math.max(0, spanSum(step + 1, b) - spanSum(step - SPAN_STEPS, b));
      return sum;
    },
  };
}
