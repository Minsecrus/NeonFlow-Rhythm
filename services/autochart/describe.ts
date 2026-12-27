import type { Onset } from './contract.ts';
import { createMelodyReader } from './melody.ts';
import type { MelodyNote } from './melody.ts';
import { clamp, quantile, rankScale } from './numeric.ts';
import type { Attack } from './onsets.ts';
import { bandShares, brightness, measureRise } from './rise.ts';
import type { Signal } from './signal.ts';
import type { BandSpectrogram } from './spectrogram.ts';
import { ringTime } from './sustain.ts';

const STRONG_QUANTILE = 0.97;
const CLEAR_NOTE = 0.5;
const SMALLEST_RANGE = 12;

/** Turns attacks into onsets, with every 0..1 field relative to the rest of the song. */
export function describeAttacks(signal: Signal, spec: BandSpectrogram, attacks: Attack[], duration: number): Onset[] {
  const melody = createMelodyReader(signal);
  const rises = attacks.map(({ time }) => measureRise(spec, time));
  const notes = attacks.map(({ time }) => melody(time));
  const loudness = attacks.map(({ salience }, i) => Math.sqrt(salience * Math.sqrt(rises[i].total)));
  const strongest = quantile(loudness, STRONG_QUANTILE) || 1;
  const bright = rankScale(rises.map(brightness));
  const height = pitchHeights(notes);
  return attacks.map(({ time }, i) => ({
    time,
    strength: clamp(loudness[i] / strongest, 0, 1),
    ...bandShares(spec, rises[i]),
    pitch: clamp(notes[i].clarity * height[i] + (1 - notes[i].clarity) * bright[i], 0, 1),
    sustain: Math.min(ringTime(spec, time, rises[i]), Math.max(0, duration - time)),
  }));
}

/** Pitch relative to the song's own melodic range. */
function pitchHeights(notes: MelodyNote[]): number[] {
  const clear = notes.filter(({ clarity }) => clarity > CLEAR_NOTE).map(({ midi }) => midi);
  const low = quantile(clear, 0.05);
  const high = Math.max(low + SMALLEST_RANGE, quantile(clear, 0.95));
  return notes.map(({ midi }) => clamp((midi - low) / (high - low), 0, 1));
}
