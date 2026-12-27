import { createPowerSpectrum, hannWindow } from './fft.ts';
import { windowedFrame } from './signal.ts';
import type { Signal } from './signal.ts';

/** Log-frequency bands: `weights[b]` applies to FFT bins from `firstBin[b]` on. */
export interface FilterBank {
  centers: Float32Array;
  firstBin: Int32Array;
  weights: Float32Array[];
}

/** Compressed band magnitudes, `bands` values per frame. Frame i is centred on i * hopSec. */
export interface BandSpectrogram {
  frames: number;
  bands: number;
  hopSec: number;
  bank: FilterBank;
  data: Float32Array;
}

const HOP_SEC = 0.005;
const WINDOW_SEC = 0.043;
const LOWEST_BAND_HZ = 30;
const HIGHEST_BAND_HZ = 10500;
const BANDS_PER_OCTAVE = 12;
/** Magnitudes far below 1 / this value stay linear, which keeps the noise floor quiet. */
const COMPRESSION_GAIN = 60;

export const compress = (magnitude: number): number => Math.log(1 + COMPRESSION_GAIN * magnitude);
export const expand = (value: number): number => (Math.exp(value) - 1) / COMPRESSION_GAIN;

export function powerOfTwoNear(samples: number): number {
  return 2 ** Math.max(5, Math.round(Math.log2(samples)));
}

/** Triangular filters on a log axis, never narrower than one bin, without duplicates. */
export function createFilterBank(size: number, rate: number, bandsPerOctave: number, lowest = LOWEST_BAND_HZ): FilterBank {
  const binHz = rate / size;
  const top = Math.min(HIGHEST_BAND_HZ, 0.46 * rate);
  const centers: number[] = [];
  for (let hz = Math.max(lowest, binHz); hz <= top; ) {
    centers.push(hz);
    hz = Math.max(hz * 2 ** (1 / bandsPerOctave), hz + binHz);
  }
  const firstBin = new Int32Array(centers.length);
  const weights = centers.map((center, b) => {
    const below = b > 0 ? centers[b - 1] : center - binHz;
    const above = b + 1 < centers.length ? centers[b + 1] : center * 2 - below;
    const first = Math.max(1, Math.ceil(below / binHz));
    const last = Math.min(size >> 1, Math.floor(above / binHz));
    firstBin[b] = first;
    const taps = new Float32Array(Math.max(1, last - first + 1));
    for (let bin = first; bin <= last; bin++) {
      const hz = bin * binHz;
      taps[bin - first] = Math.max(0, hz < center ? (hz - below) / (center - below) : (above - hz) / (above - center));
    }
    return taps;
  });
  return { centers: Float32Array.from(centers), firstBin, weights };
}

/** Amplitude scale that makes band magnitudes independent of the window length. */
export const windowGain = (window: Float32Array): number => 2 / window.reduce((sum, w) => sum + w, 0);

export function bandMagnitude(bank: FilterBank, band: number, power: Float32Array, gain: number): number {
  const taps = bank.weights[band];
  const first = bank.firstBin[band];
  let sum = 0;
  for (let i = 0; i < taps.length; i++) sum += taps[i] * power[first + i];
  return gain * Math.sqrt(sum);
}

export function computeSpectrogram(signal: Signal, onProgress: (fraction: number) => void): BandSpectrogram {
  const size = powerOfTwoNear(WINDOW_SEC * signal.rate);
  const hop = Math.max(1, Math.round(HOP_SEC * signal.rate));
  const bank = createFilterBank(size, signal.rate, BANDS_PER_OCTAVE);
  const bands = bank.centers.length;
  const frames = Math.floor(signal.samples.length / hop) + 1;
  const data = new Float32Array(frames * bands);
  const window = hannWindow(size);
  const gain = windowGain(window);
  const spectrum = createPowerSpectrum(size);
  const frame = new Float32Array(size);
  const power = new Float32Array((size >> 1) + 1);
  for (let f = 0; f < frames; f++) {
    windowedFrame(signal, f * hop, window, frame);
    spectrum(frame, power);
    for (let b = 0; b < bands; b++) data[f * bands + b] = compress(bandMagnitude(bank, b, power, gain));
    if (f % 2048 === 0) onProgress(f / frames);
  }
  return { frames, bands, hopSec: hop / signal.rate, bank, data };
}
