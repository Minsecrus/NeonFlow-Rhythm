import type { Accent } from './accents.ts';
import { extendBeats, followBeats, smoothBeats } from './elasticBeats.ts';
import { clamp, median } from './numeric.ts';
import { gridSupport, rateBeats } from './rating.ts';
import { candidatePeriods, fitGrid, layGrid } from './steadyGrid.ts';

export interface BeatTrack {
  beats: number[];
  bpm: number;
  /** 0..1, how much the beats can be trusted. */
  confidence: number;
}

interface Hypothesis {
  beats: number[];
  support: number;
  score: number;
}

const FEWEST_BEATS = 4;
const HALF_OCTAVE = Math.SQRT2;
/** How much more the elastic beats must explain to replace a constant tempo. */
const ELASTIC_MARGIN = 0.05;
/** The best of many grids reaches about this over the root of the accent count by pure chance. */
const LUCK = 3;
const MAX_LUCK = 0.95;
/** Fewer accents than this establish a tempo only in part. */
const ENOUGH_ACCENTS = 24;

/** Beats at a constant tempo if one fits, otherwise beats that follow the tempo; null when there is no rhythm. */
export function findBeats(accents: Accent[], duration: number): BeatTrack | null {
  const steady = pickBest(accents, steadyBeats(accents, duration));
  if (!steady) return null;
  const elastic = pickBest(accents, elasticBeats(accents, duration, bpmOf(steady.beats)));
  const { beats, support } = elastic && elastic.support > steady.support + ELASTIC_MARGIN ? elastic : steady;
  return { beats, bpm: bpmOf(beats), confidence: trust(support, accents.length) };
}

function pickBest(accents: Accent[], options: number[][]): Hypothesis | null {
  let best: Hypothesis | null = null;
  for (const beats of options) {
    if (beats.length < FEWEST_BEATS) continue;
    const support = gridSupport(accents, beats);
    const score = rateBeats(accents, beats, support);
    if (!best || score > best.score) best = { beats, support, score };
  }
  return best;
}

/** Every plausible constant tempo, on the beat and half a beat later. */
function steadyBeats(accents: Accent[], duration: number): number[][] {
  return candidatePeriods(accents, duration).flatMap((candidate) => {
    const { period, phase } = fitGrid(accents, candidate, duration);
    return [phase, phase + period / 2].map((start) => layGrid({ period, phase: start }, duration));
  });
}

/** The tracked beats, their offbeats, and both at double or half the tempo. */
function elasticBeats(accents: Accent[], duration: number, bpm: number): number[][] {
  const tracked = followBeats(accents, duration, bpm / HALF_OCTAVE, bpm * HALF_OCTAVE);
  const beats = extendBeats(smoothBeats(tracked, accents), duration);
  const offbeats = beats.slice(1).map((time, i) => (time + beats[i]) / 2);
  return [
    beats,
    extendBeats(offbeats, duration),
    [...beats, ...offbeats].sort((a, b) => a - b),
    beats.filter((_, i) => i % 2 === 0),
    beats.filter((_, i) => i % 2 === 1),
  ];
}

const bpmOf = (beats: number[]): number => 60 / median(beats.slice(1).map((time, i) => time - beats[i]));

/** Support beyond what chance would give the best of many grids. */
function trust(support: number, accentCount: number): number {
  const byLuck = Math.min(MAX_LUCK, LUCK / Math.sqrt(accentCount));
  return clamp((support - byLuck) / (1 - byLuck), 0, 1) * Math.min(1, accentCount / ENOUGH_ACCENTS);
}
