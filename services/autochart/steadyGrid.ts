import { firstAt, SLOT_WEIGHTS, SLOTS_PER_BEAT } from './accents.ts';
import type { Accent } from './accents.ts';
import { LineFit } from './numeric.ts';

/** Beats at phase + n * period. */
export interface Grid {
  period: number;
  phase: number;
}

const SLOWEST_HZ = 62 / 60;
const FASTEST_HZ = 215 / 60;
const STEP_HZ = 0.02;
/** Windows keep the pulse visible when the tempo drifts. */
const WINDOW_SEC = 12;
const WINDOW_STEP_SEC = 6;
const FEWEST_ACCENTS = 4;
const MAX_CANDIDATES = 12;
/** Pulses of the beat, the half beat and the quarter beat. */
const HARMONICS = [1, 2, 4];
const PHASE_STEPS = 96;
const FIT_ROUNDS = 4;
const FIT_TOLERANCE_SEC = 0.03;

interface Pulse {
  re: number;
  im: number;
  /** 1 when all accents sit exactly on the pulse, near 0 when they ignore it. */
  strength: number;
}

/** Sum of the accents as arrows that turn once per pulse. */
function measurePulse(accents: Accent[], hz: number, from = 0, to = accents.length): Pulse {
  let re = 0;
  let im = 0;
  let total = 1e-9;
  for (let i = from; i < to; i++) {
    const { time, weight } = accents[i];
    const angle = 2 * Math.PI * hz * time;
    re += weight * Math.cos(angle);
    im += weight * Math.sin(angle);
    total += weight;
  }
  return { re: re / total, im: im / total, strength: Math.hypot(re, im) / total };
}

/** Beat periods whose multiples and fractions collect the most rhythm, best first. */
export function candidatePeriods(accents: Accent[], duration: number): number[] {
  const strengths = pulseStrengths(accents, duration);
  const at = (k: number): number => strengths[Math.min(strengths.length - 1, k)];
  const evidence = (k: number): number => at(k) + Math.max(at(2 * k), at(3 * k)) + 0.5 * at(4 * k);
  const found: { k: number; score: number }[] = [];
  for (let k = Math.ceil(SLOWEST_HZ / STEP_HZ); k <= FASTEST_HZ / STEP_HZ; k++) {
    const score = evidence(k);
    if (score > 0 && score >= evidence(k - 1) && score > evidence(k + 1)) found.push({ k, score });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, MAX_CANDIDATES).map(({ k }) => 1 / (k * STEP_HZ));
}

/** Strength of the pulse at every multiple of STEP_HZ, summed over windows. */
function pulseStrengths(accents: Accent[], duration: number): Float64Array {
  const strengths = new Float64Array(Math.ceil((4 * FASTEST_HZ) / STEP_HZ) + 2);
  for (let start = 0; start === 0 || start + WINDOW_STEP_SEC < duration; start += WINDOW_STEP_SEC) {
    const from = firstAt(accents, start);
    const to = firstAt(accents, start + WINDOW_SEC);
    if (to - from < FEWEST_ACCENTS) continue;
    const weight = accents.slice(from, to).reduce((sum, accent) => sum + accent.weight, 0);
    for (let k = 1; k < strengths.length; k++) {
      strengths[k] += weight * measurePulse(accents, k * STEP_HZ, from, to).strength;
    }
  }
  return strengths;
}

/** The constant grid with about this period that fits the whole song best. */
export function fitGrid(accents: Accent[], period: number, duration: number): Grid {
  // A quarter turn over the whole song is the finest difference that still matters.
  const step = 0.25 / duration;
  const reach = Math.ceil((0.6 * STEP_HZ) / step);
  let best = 1 / period;
  let bestScore = -1;
  for (let s = -reach; s <= reach; s++) {
    const hz = 1 / period + s * step;
    const score = HARMONICS.reduce((sum, harmonic) => sum + measurePulse(accents, harmonic * hz).strength, 0);
    if (score > bestScore) [best, bestScore] = [hz, score];
  }
  return leastSquares(accents, { period: 1 / best, phase: bestPhase(accents, best) });
}

function bestPhase(accents: Accent[], hz: number): number {
  const pulses = HARMONICS.map((harmonic) => ({ harmonic, ...measurePulse(accents, harmonic * hz) }));
  let best = 0;
  let bestScore = -Infinity;
  for (let s = 0; s < PHASE_STEPS; s++) {
    const score = pulses.reduce((sum, { harmonic, re, im }) => {
      const angle = (2 * Math.PI * harmonic * s) / PHASE_STEPS;
      return sum + re * Math.cos(angle) + im * Math.sin(angle);
    }, 0);
    if (score > bestScore) [best, bestScore] = [s, score];
  }
  return best / PHASE_STEPS / hz;
}

function leastSquares(accents: Accent[], start: Grid): Grid {
  let { period, phase } = start;
  for (let round = 0; round < FIT_ROUNDS; round++) {
    const tolerance = Math.min(FIT_TOLERANCE_SEC, period / SLOTS_PER_BEAT / 2);
    const fit = new LineFit();
    for (const { time, weight } of accents) {
      const slot = Math.round(((time - phase) / period) * SLOTS_PER_BEAT);
      const beat = slot / SLOTS_PER_BEAT;
      const residual = time - phase - beat * period;
      if (Math.abs(residual) >= tolerance) continue;
      const slotWeight = SLOT_WEIGHTS[((slot % SLOTS_PER_BEAT) + SLOTS_PER_BEAT) % SLOTS_PER_BEAT];
      fit.add(beat, residual, weight * (1 - (residual / tolerance) ** 2) ** 2 * slotWeight);
    }
    const line = fit.solve();
    if (!line) break;
    period += line.slope;
    phase += line.offset;
  }
  return { period, phase };
}

export function layGrid({ period, phase }: Grid, duration: number): number[] {
  const beats: number[] = [];
  for (let n = Math.ceil(-phase / period); phase + n * period < duration; n++) beats.push(Math.max(0, phase + n * period));
  return beats;
}
