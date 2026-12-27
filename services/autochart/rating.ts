import { firstAt, SLOTS_PER_BEAT, visitSlots } from './accents.ts';
import type { Accent } from './accents.ts';
import { clamp, mean } from './numeric.ts';

const NEAR_BEAT_SEC = 0.04;
const NEAR_SLOT_SEC = 0.03;
const ON_GRID_SEC = 0.025;
/** Tapping studies put the preferred tempo near 120-130 BPM, with a broad log-normal spread. */
const PREFERRED_BPM = 125;
const PREFERENCE_OCTAVES = 0.6;
const SUPPORT_WEIGHT = 2;
const REPETITION_WEIGHT = 2;
/** A wrong 3/2 period only fits the even multiples, so three beats matter as much as four. */
const REPEATS_IN_BEATS = [1, 2, 3, 4];

type AccentPart = 'weight' | 'kick' | 'snare';

/** The strongest accent near each of the given times. */
export function accentsAt(accents: Accent[], times: number[], part: AccentPart, reach = NEAR_BEAT_SEC): number[] {
  return times.map((time) => {
    let best = 0;
    for (let i = firstAt(accents, time - reach); i < accents.length && accents[i].time <= time + reach; i++) {
      best = Math.max(best, accents[i][part]);
    }
    return best;
  });
}

/** Share (0..1) of the accents that lie on quarter beats, corrected for chance hits. */
export function gridSupport(accents: Accent[], beats: number[]): number {
  let hits = 0;
  let chance = 0;
  let total = 1e-9;
  for (let n = 0; n + 1 < beats.length; n++) {
    const step = (beats[n + 1] - beats[n]) / SLOTS_PER_BEAT;
    const tolerance = Math.min(ON_GRID_SEC, step / 3);
    visitSlots(accents, beats[n], beats[n + 1], ({ weight }, _, distance) => {
      if (Math.abs(distance) < tolerance) hits += weight;
      chance += (weight * 2 * tolerance) / step;
      total += weight;
    });
  }
  return clamp((hits - chance) / (total - chance), 0, 1);
}

/**
 * How natural it is to tap these beats. Half and double tempo and the offbeat fit
 * the accents equally well, so this looks at the tempo itself, at what falls on
 * the beats and at whether the rhythm repeats after whole beats.
 */
export function rateBeats(accents: Accent[], beats: number[], support: number): number {
  const bpm = (60 * (beats.length - 1)) / (beats[beats.length - 1] - beats[0]);
  const octaves = Math.log2(bpm / PREFERRED_BPM) / PREFERENCE_OCTAVES;
  return SUPPORT_WEIGHT * support
    - 0.5 * octaves * octaves
    + mean(accentsAt(accents, beats, 'weight'))
    + backbeat(accentsAt(accents, beats, 'kick'), accentsAt(accents, beats, 'snare'))
    + REPETITION_WEIGHT * repetition(accents, beats);
}

/** 1 when kicks fall on every second beat and snares on all the others. */
function backbeat(kick: number[], snare: number[]): number {
  const every = (values: number[], parity: number): number => mean(values.filter((_, i) => i % 2 === parity));
  const [evenKick, oddKick] = [every(kick, 0), every(kick, 1)];
  const strongest = Math.max(evenKick, oddKick) + 1e-9;
  const snareLead = every(snare, 1) - every(snare, 0);
  return Math.max(0, (snareLead * evenKick) / strongest, (-snareLead * oddKick) / strongest);
}

/** Mean autocorrelation of the rhythm, read in quarter beats so that a drifting tempo does not blur it. */
function repetition(accents: Accent[], beats: number[]): number {
  const slots = beats.slice(1).flatMap((next, n) =>
    Array.from({ length: SLOTS_PER_BEAT }, (_, slot) => beats[n] + (slot / SLOTS_PER_BEAT) * (next - beats[n])));
  const rhythm = accentsAt(accents, slots, 'weight', NEAR_SLOT_SEC);
  const average = mean(rhythm);
  const centred = rhythm.map((value) => value - average);
  const energy = mean(centred.map((value) => value * value)) + 1e-9;
  return mean(REPEATS_IN_BEATS.map((distance) => {
    const later = centred.slice(distance * SLOTS_PER_BEAT);
    return mean(later.map((value, i) => value * centred[i])) / energy;
  }));
}
