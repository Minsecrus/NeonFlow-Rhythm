import { createPowerSpectrum, hannWindow } from './fft.ts';
import { clamp } from './numeric.ts';
import { windowedFrame } from './signal.ts';
import type { Signal } from './signal.ts';
import { powerOfTwoNear, windowGain } from './spectrogram.ts';

/** The most prominent new pitch of an attack; `clarity` is 0 for noise, 1 for a clear note. */
export interface MelodyNote {
  midi: number;
  clarity: number;
}

const WINDOW_SEC = 0.09;
const LOWEST_MIDI = 48;
const HIGHEST_MIDI = 96;
const NOTES = HIGHEST_MIDI - LOWEST_MIDI + 1;
const HARMONIC_SEMITONES = [0, 12, 19, 24, 28];
const HARMONIC_DECAY = 0.75;
/** Overtones are looked up to this many semitones above LOWEST_MIDI. */
const SEMITONES = 61;
/** Peak-to-average salience at which a sound counts as fully pitched. */
const CLEAR_PEAK = 3;
const NOISY_PEAK = 1.6;
/** A new note adds at least this share of the loudest partial then sounding. */
const AUDIBLE_SHARE = 0.4;

export function createMelodyReader(signal: Signal): (time: number) => MelodyNote {
  const spectrum = createSemitoneSpectrum(signal);
  return (time) => {
    const before = spectrum(time - WINDOW_SEC / 2);
    const after = spectrum(time + 0.6 * WINDOW_SEC);
    const added = after.map((value, i) => Math.max(0, value - before[i]));
    const saliences = Array.from({ length: NOTES }, (_, note) =>
      HARMONIC_SEMITONES.reduce((sum, step, h) => sum + HARMONIC_DECAY ** h * Math.sqrt(added[note + step] ?? 0), 0));
    const best = Math.max(...saliences);
    const average = saliences.reduce((a, b) => a + b, 0) / NOTES;
    const midi = LOWEST_MIDI + saliences.indexOf(best);
    if (average === 0) return { midi, clarity: 0 };
    const peaked = clamp((best / average - NOISY_PEAK) / (CLEAR_PEAK - NOISY_PEAK), 0, 1);
    // Ripple in a held chord looks tonal too, but adds little to what already sounds.
    const share = Math.max(...added.subarray(0, NOTES)) / Math.max(...after.subarray(0, NOTES));
    return { midi, clarity: peaked * clamp(share / AUDIBLE_SHARE, 0, 1) };
  };
}

/** Magnitude around each semitone from LOWEST_MIDI on, for a window centred on `time`. */
function createSemitoneSpectrum(signal: Signal): (time: number) => Float32Array {
  const size = powerOfTwoNear(WINDOW_SEC * signal.rate);
  const window = hannWindow(size);
  const gain = windowGain(window);
  const spectrum = createPowerSpectrum(size);
  const frame = new Float32Array(size);
  const power = new Float32Array((size >> 1) + 1);
  const binAt = (semitone: number): number => {
    const hz = 440 * 2 ** ((LOWEST_MIDI + semitone - 0.5 - 69) / 12);
    return Math.min(size >> 1, Math.round((hz * size) / signal.rate));
  };
  return (time) => {
    windowedFrame(signal, time * signal.rate, window, frame);
    spectrum(frame, power);
    return Float32Array.from({ length: SEMITONES }, (_, i) => {
      let peak = power[binAt(i)];
      for (let bin = binAt(i) + 1; bin < binAt(i + 1); bin++) peak = Math.max(peak, power[bin]);
      return gain * Math.sqrt(peak);
    });
  };
}
