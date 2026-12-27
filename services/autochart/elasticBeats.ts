import { SLOT_WEIGHTS, SLOTS_PER_BEAT, visitSlots } from './accents.ts';
import type { Accent } from './accents.ts';
import { LineFit, mean, movingAverage } from './numeric.ts';

const FRAME_SEC = 0.01;
const PULSE_WIDTH_SEC = 0.018;
const LEVEL_SEC = 4;
/** Reward for accents half a beat and a quarter beat before a beat, next to 1 on the beat. */
const HALF_REWARD = 0.5;
const QUARTER_REWARD = 0.2;
/** Cost of a gradual tempo change, per relative change of the beat interval. */
const DRIFT_COST = 130;
/** Largest interval change (in frames) still treated as gradual. */
const DRIFT_REACH = 5;
/** Flat cost of an abrupt tempo change. */
const JUMP_COST = 20;
/** Values of `origin` that are no interval index. */
const START = 255;
const JUMP = 254;

const SMOOTHING_TOLERANCES_SEC = [0.05, 0.035, 0.03];
const SMOOTHING_BEATS = 6;
const SMOOTHING_RIDGE = 0.5;
const ENOUGH_WEIGHT = 0.3;
const SHORTEST_BEAT_SEC = 0.1;
const EDGE_BEATS = 8;

/** Best chain of beats per end frame and per last beat interval; intervals are indices from `shortest` on. */
interface Chains {
  shortest: number;
  intervals: number;
  score: Float32Array;
  /** Interval index of the beat before, or START or JUMP. */
  origin: Uint8Array;
  bestAt: Uint8Array;
}

/**
 * Dynamic programming beat tracker for songs without a constant tempo. Every beat
 * remembers its interval, so the tempo can drift cheaply and jump at a high price.
 */
export function followBeats(accents: Accent[], duration: number, slowestBpm: number, fastestBpm: number): number[] {
  const pulse = pulseCurve(accents, duration);
  const frames = pulse.length;
  const shortest = Math.round(60 / fastestBpm / FRAME_SEC);
  const intervals = Math.round(60 / slowestBpm / FRAME_SEC) - shortest + 1;
  const score = new Float32Array(frames * intervals);
  const origin = new Uint8Array(frames * intervals).fill(START);
  const bestAt = new Uint8Array(frames);
  const pulseAt = (t: number): number => pulse[Math.max(0, t)];
  for (let t = 0; t < frames; t++) {
    let best = -Infinity;
    for (let i = 0; i < intervals; i++) {
      const interval = shortest + i;
      const before = t - interval;
      let previous = 0;
      if (before >= 0) {
        previous = score[before * intervals + bestAt[before]] - JUMP_COST;
        let from = JUMP;
        for (let j = Math.max(0, i - DRIFT_REACH); j <= Math.min(intervals - 1, i + DRIFT_REACH); j++) {
          const candidate = score[before * intervals + j] - (DRIFT_COST * Math.abs(i - j)) / interval;
          if (candidate > previous) [previous, from] = [candidate, j];
        }
        origin[t * intervals + i] = from;
      }
      const half = interval >> 1;
      const quarter = interval >> 2;
      const reward = pulseAt(t) + HALF_REWARD * pulseAt(t - half)
        + QUARTER_REWARD * (pulseAt(t - quarter) + pulseAt(t - half - quarter));
      const total = previous + reward * interval * FRAME_SEC;
      score[t * intervals + i] = total;
      if (total > best) [best, bestAt[t]] = [total, i];
    }
  }
  return traceBack({ shortest, intervals, score, origin, bestAt });
}

function traceBack({ shortest, intervals, score, origin, bestAt }: Chains): number[] {
  const frames = bestAt.length;
  const endScore = (t: number): number => score[t * intervals + bestAt[t]];
  let t = frames - 1;
  for (let k = Math.max(0, frames - shortest - intervals); k < frames; k++) if (endScore(k) > endScore(t)) t = k;
  const beats: number[] = [];
  for (let i = bestAt[t]; ; ) {
    beats.push(t * FRAME_SEC);
    const from = origin[t * intervals + i];
    if (from === START) return beats.reverse();
    t -= shortest + i;
    i = from === JUMP ? bestAt[t] : from;
  }
}

/** Accents as narrow bumps, levelled so that quiet passages steer the tempo too. */
function pulseCurve(accents: Accent[], duration: number): Float32Array {
  const curve = new Float32Array(Math.ceil(duration / FRAME_SEC) + 1);
  const reach = Math.ceil((3 * PULSE_WIDTH_SEC) / FRAME_SEC);
  for (const { time, weight } of accents) {
    const centre = Math.round(time / FRAME_SEC);
    for (let t = Math.max(0, centre - reach); t <= Math.min(curve.length - 1, centre + reach); t++) {
      const distance = (t * FRAME_SEC - time) / PULSE_WIDTH_SEC;
      curve[t] = Math.max(curve[t], weight * Math.exp(-0.5 * distance * distance));
    }
  }
  const local = movingAverage(curve, Math.round(LEVEL_SEC / FRAME_SEC));
  const overall = mean(curve) + 1e-9;
  return curve.map((value, t) => value / (local[t] + 0.3 * overall) - 1);
}

/** Moves each beat onto a line fitted through the accents around it, which removes jitter but keeps tempo changes. */
export function smoothBeats(beats: number[], accents: Accent[]): number[] {
  for (const tolerance of SMOOTHING_TOLERANCES_SEC) {
    beats = beats.map((_, n) => smoothBeat(beats, n, accents, tolerance));
  }
  return beats.filter((time, n) => n === 0 || time > beats[n - 1] + SHORTEST_BEAT_SEC);
}

function smoothBeat(beats: number[], n: number, accents: Accent[], tolerance: number): number {
  const fit = new LineFit();
  for (let k = Math.max(0, n - SMOOTHING_BEATS); k < Math.min(beats.length - 1, n + SMOOTHING_BEATS); k++) {
    const limit = Math.min(tolerance, (beats[k + 1] - beats[k]) / SLOTS_PER_BEAT / 2);
    visitSlots(accents, beats[k], beats[k + 1], ({ weight }, slot, distance) => {
      const away = k + slot / SLOTS_PER_BEAT - n;
      const closeness = 1 - (distance / limit) ** 2;
      const nearness = 1 - (away / (SMOOTHING_BEATS + 1)) ** 2;
      if (closeness > 0) fit.add(away, distance, weight * closeness * nearness ** 2 * SLOT_WEIGHTS[slot]);
    });
  }
  const line = fit.weight >= ENOUGH_WEIGHT ? fit.solve(SMOOTHING_RIDGE) : null;
  return beats[n] + (line?.offset ?? 0);
}

/** Continues the first and the last local tempo so that the beats cover the whole song. */
export function extendBeats(beats: number[], duration: number): number[] {
  const last = beats.length - 1;
  const reach = Math.min(EDGE_BEATS, last);
  const head = (beats[reach] - beats[0]) / reach;
  const tail = (beats[last] - beats[last - reach]) / reach;
  const all = beats.filter((time) => time >= 0 && time < duration);
  while (all[0] - head >= 0) all.unshift(all[0] - head);
  while (all[all.length - 1] + tail < duration) all.push(all[all.length - 1] + tail);
  return all;
}
