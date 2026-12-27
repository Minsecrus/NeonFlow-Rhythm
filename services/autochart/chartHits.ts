// Decides which onsets are worth a note at all, and where they sit in the music.

import type { AudioAnalysis } from './contract.ts';
import { END_MARGIN, FIRST_NOTE_TIME, SILENCE_LEVEL } from './chartLimits.ts';
import { clamp, lerp, lowerBound, quantile, ramp } from './chartMath.ts';

export interface Hit {
  time: number;
  strength: number;
  pitch: number;
  sustain: number;
  /** Mostly low energy: a kick or a bass note, not a part of the melody. */
  isBass: boolean;
  /** Sixteenth notes since the first bar line, so step % 16 is the place in the bar. */
  step: number;
  /** How loud the passage is within the song, 0..1. */
  intensity: number;
}

/** A steady 120 BPM, for clips too short to have beats. */
const FALLBACK_BEATS = [0, 0.5];
const PASSAGE_SECONDS = 4;
/** Shifts in beats at which a rhythm usually repeats itself. */
const REPEAT_BEATS = [-8, -4, -2, -1, 1, 2, 4, 8];
const REPEAT_TOLERANCE = 0.08;
const REPEAT_WEIGHT = 0.5;
/** What prominence plus repetition must reach, for a loose and for a firm beat.
 *  Raise them for cleaner charts, lower them for denser ones. */
const LOOSE_PROOF = 0.9;
const FIRM_PROOF = 0.4;

export function findHits(analysis: AudioAnalysis): Hit[] {
  const { duration, downbeat, onsets } = analysis;
  const beats = analysis.beats.length > 1 ? analysis.beats : FALLBACK_BEATS;
  const loudness = loudnessReader(analysis.energy);
  const isCredible = credibilityTest(analysis, beats);
  const hits = onsets.filter(({ time }, i) =>
    time >= FIRST_NOTE_TIME && time <= duration - END_MARGIN
    && loudness(time, time + 0.1) >= SILENCE_LEVEL && isCredible(i));

  const levels = hits.map(({ time }) => loudness(time - PASSAGE_SECONDS / 4, time + PASSAGE_SECONDS / 4));
  const quiet = quantile(levels, 0.1);
  const loud = quantile(levels, 0.9);
  // A song without real dynamics should not get invented ones.
  const range = Math.max(0.25, loud - quiet);
  return hits.map(({ time, strength, pitch, sustain, low }, i) => ({
    time,
    strength,
    pitch,
    sustain,
    isBass: low > 0.5,
    step: Math.round((beatPosition(beats, time) - downbeat) * 4),
    intensity: clamp(0.5 + (levels[i] - (quiet + loud) / 2) / range, 0, 1),
  }));
}

/** Detectors report many faint attacks that nobody hears. One is worth a note if
 *  it stands out from its surroundings or if the rhythm around it repeats it;
 *  the less the song follows a beat, the more of that it takes. */
function credibilityTest({ duration, onsets, confidence }: AudioAnalysis, beats: number[]): (index: number) => boolean {
  const times = onsets.map((onset) => onset.time);
  const positions = times.map((time) => beatPosition(beats, time));
  const isStruck = (position: number) =>
    positions[lowerBound(positions, position - REPEAT_TOLERANCE)] <= position + REPEAT_TOLERANCE;
  const proof = lerp(LOOSE_PROOF, FIRM_PROOF, ramp(confidence, 0.5, 1));

  // How strong the stronger onsets around each second of the song are.
  const usual = Array.from({ length: Math.ceil(duration) }, (_, second) => {
    const from = lowerBound(times, second - PASSAGE_SECONDS);
    const to = lowerBound(times, second + PASSAGE_SECONDS);
    return quantile(onsets.slice(from, to).map((onset) => onset.strength), 0.75);
  });

  return (index) => {
    const prominence = onsets[index].strength / usual[Math.floor(times[index])];
    const repeats = REPEAT_BEATS.filter((shift) => isStruck(positions[index] + shift)).length / REPEAT_BEATS.length;
    return prominence + REPEAT_WEIGHT * repeats >= proof;
  };
}

/** Fractional beat index; the first and last beat length carry on outside the beats. */
function beatPosition(beats: number[], time: number): number {
  const index = clamp(lowerBound(beats, time) - 1, 0, beats.length - 2);
  return index + (time - beats[index]) / (beats[index + 1] - beats[index]);
}

/** Mean loudness between two times, relative to the loudest moment. */
function loudnessReader({ hop, values }: AudioAnalysis['energy']): (from: number, to: number) => number {
  const peak = values.reduce((max, value) => Math.max(max, value), 0);
  if (peak === 0) return () => 1;
  return (from, to) => {
    const part = values.slice(Math.max(0, Math.floor(from / hop)), Math.floor(to / hop) + 1);
    return part.reduce((sum, value) => sum + value, 0) / part.length / peak;
  };
}
