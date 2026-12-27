import type { Accent } from './accents.ts';
import { mean } from './numeric.ts';
import { accentsAt } from './rating.ts';
import type { BandSpectrogram } from './spectrogram.ts';

const BEATS_PER_BAR = 4;
const HARMONY_LOWEST_HZ = 60;
const HARMONY_HIGHEST_HZ = 1500;
/** Comparing two beats on either side hides single melody notes. */
const CHORD_BEATS = 2;
/** Chords change on bar lines far more reliably than any drum marks them. */
const ACCENT_WEIGHT = 0.5;

/** Index 0..3 of the first bar line, assuming 4/4: chords change, kicks land and snares rest there. */
export function findDownbeat(spec: BandSpectrogram, accents: Accent[], beats: number[]): number {
  if (beats.length < BEATS_PER_BAR) return 0;
  const harmony = foldByBar(harmonyChanges(spec, beats));
  const [all, kick, snare] = (['weight', 'kick', 'snare'] as const).map((part) => foldByBar(accentsAt(accents, beats, part)));
  const scores = harmony.map((change, i) => change + ACCENT_WEIGHT * (all[i] + kick[i] - snare[i]));
  return scores.indexOf(Math.max(...scores));
}

/** Mean per position in the bar, relative to the mean over all positions. */
function foldByBar(values: number[]): number[] {
  const means = Array.from({ length: BEATS_PER_BAR }, (_, position) =>
    mean(values.filter((_, i) => i % BEATS_PER_BAR === position)));
  const overall = mean(means) + 1e-9;
  return means.map((value) => value / overall - 1);
}

/** How much the spectrum of the beats before each beat differs from that of the beats after it. */
function harmonyChanges(spec: BandSpectrogram, beats: number[]): number[] {
  const bands = Array.from(spec.bank.centers.keys())
    .filter((b) => spec.bank.centers[b] >= HARMONY_LOWEST_HZ && spec.bank.centers[b] <= HARMONY_HIGHEST_HZ);
  const chord = (from: number, to: number): number[] => {
    const first = Math.round(beats[from] / spec.hopSec);
    const end = Math.min(spec.frames, Math.round((beats[to] ?? Infinity) / spec.hopSec));
    return bands.map((band) => {
      let sum = 0;
      for (let f = first; f < end; f++) sum += spec.data[f * spec.bands + band];
      return sum;
    });
  };
  return beats.map((_, i) => {
    if (i < CHORD_BEATS || i + CHORD_BEATS > beats.length) return 0;
    return 1 - correlation(chord(i - CHORD_BEATS, i), chord(i, i + CHORD_BEATS));
  });
}

function correlation(a: number[], b: number[]): number {
  const [meanA, meanB] = [mean(a), mean(b)];
  let ab = 0;
  let aa = 0;
  let bb = 0;
  a.forEach((value, i) => {
    ab += (value - meanA) * (b[i] - meanB);
    aa += (value - meanA) ** 2;
    bb += (b[i] - meanB) ** 2;
  });
  return aa > 1e-3 && bb > 1e-3 ? ab / Math.sqrt(aa * bb) : 1;
}
