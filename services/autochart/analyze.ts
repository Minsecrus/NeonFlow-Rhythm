// Song analysis for the auto-charter: PCM in, onsets, beats and loudness out.
// Runs in a worker, so nothing here may touch the DOM.

import { toAccents } from './accents.ts';
import { findBeats } from './beats.ts';
import type { AnalysisProgress, AnalyzeAudio, AudioAnalysis } from './contract.ts';
import { describeAttacks } from './describe.ts';
import { findDownbeat } from './downbeat.ts';
import { computeNovelty } from './novelty.ts';
import { clamp, movingAverage, quantile } from './numeric.ts';
import { pickPeaks, refineAttacks } from './onsets.ts';
import { prepareSignal } from './signal.ts';
import type { Signal } from './signal.ts';
import { computeSpectrogram } from './spectrogram.ts';

const FALLBACK_BPM = 120;
const ENERGY_HOP_SEC = 0.05;
const ENERGY_BLUR_SEC = 0.2;
const LOUD_QUANTILE = 0.98;
/** Shorter clips hold too few beats to estimate a tempo at all. */
const SHORTEST_RHYTHM_SEC = 1.5;

export const analyzeAudio: AnalyzeAudio = (samples, sampleRate, onProgress = () => {}) => {
  const duration = samples.length / sampleRate;
  onProgress(0);
  const signal = prepareSignal(samples, sampleRate);
  const analysis = signal ? analyzeSignal(signal, duration, onProgress) : withoutRhythm(duration);
  onProgress(1);
  return analysis;
};

function analyzeSignal(signal: Signal, duration: number, onProgress: AnalysisProgress): AudioAnalysis {
  const spec = computeSpectrogram(signal, (fraction) => onProgress(0.05 + 0.3 * fraction));
  const novelty = computeNovelty(spec);
  onProgress(0.4);
  const attacks = refineAttacks(signal, pickPeaks(novelty)).filter(({ time }) => time < duration);
  onProgress(0.7);
  const onsets = describeAttacks(signal, spec, attacks, duration);
  onProgress(0.8);
  const heard = { onsets, energy: energyEnvelope(signal) };
  const accents = toAccents(onsets, novelty);
  const track = duration < SHORTEST_RHYTHM_SEC ? null : findBeats(accents, duration);
  if (!track) return { ...withoutRhythm(duration), ...heard };
  return { duration, ...track, downbeat: findDownbeat(spec, accents, track.beats), ...heard };
}

/** A plain 120 BPM grid with zero confidence. */
function withoutRhythm(duration: number): AudioAnalysis {
  const period = 60 / FALLBACK_BPM;
  return {
    duration,
    bpm: FALLBACK_BPM,
    confidence: 0,
    beats: Array.from({ length: Math.ceil(duration / period) }, (_, i) => i * period),
    downbeat: 0,
    onsets: [],
    energy: { hop: ENERGY_HOP_SEC, values: new Array<number>(Math.max(1, Math.ceil(duration / ENERGY_HOP_SEC))).fill(0) },
  };
}

function energyEnvelope({ samples, rate }: Signal): AudioAnalysis['energy'] {
  const block = Math.max(1, Math.round(ENERGY_HOP_SEC * rate));
  const power = new Float32Array(Math.max(1, Math.ceil(samples.length / block)));
  samples.forEach((sample, i) => { power[Math.floor(i / block)] += (sample * sample) / block; });
  const smooth = movingAverage(power, Math.round(ENERGY_BLUR_SEC / ENERGY_HOP_SEC)).map(Math.sqrt);
  const loud = quantile(smooth, LOUD_QUANTILE) || 1;
  return { hop: block / rate, values: Array.from(smooth, (value) => clamp(value / loud, 0, 1)) };
}
