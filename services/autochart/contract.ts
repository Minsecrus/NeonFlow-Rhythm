// Shared shapes for the auto-charter. This module is types only, so the
// analysis worker, the chart generator and Node based tests can all import it.

/** One detected musical attack. Every 0..1 field is normalised over the song. */
export interface Onset {
  /** Attack position in seconds from the start of the audio buffer. */
  time: number;
  /** Salience of the attack, 0..1 (1 = the strongest attacks in the song). */
  strength: number;
  /** Share of the attack's energy per band; low + mid + high is about 1. */
  low: number;
  mid: number;
  high: number;
  /** Brightness of the attack, 0 (dark) .. 1 (bright). Drives lane choice. */
  pitch: number;
  /** Seconds the sound keeps ringing after the attack. Drives hold notes. */
  sustain: number;
}

export interface AudioAnalysis {
  /** Length of the audio in seconds. */
  duration: number;
  /** Representative tempo in beats per minute. */
  bpm: number;
  /** 0..1, how much the beat grid can be trusted. */
  confidence: number;
  /** Beat times in seconds, strictly increasing, covering the whole song. */
  beats: number[];
  /** Index (0..3) in `beats` of the first bar line, assuming 4/4. */
  downbeat: number;
  /** Attacks in seconds, strictly increasing in time. */
  onsets: Onset[];
  /** Smoothed loudness envelope, 0..1. */
  energy: { hop: number; values: number[] };
}

export type AnalysisProgress = (fraction: number) => void;

/** `samples` is mono PCM at any rate from 8 kHz to 192 kHz. */
export type AnalyzeAudio = (
  samples: Float32Array,
  sampleRate: number,
  onProgress?: AnalysisProgress,
) => AudioAnalysis;
