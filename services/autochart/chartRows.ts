// Picks the hits a difficulty plays and decides which become chords and holds.

import type { Hit } from './chartHits.ts';
import { PEAK_WINDOW } from './chartLimits.ts';
import type { ChartDifficulty, ChartLimits } from './chartLimits.ts';
import { lerp, lowerBound } from './chartMath.ts';

/** All notes at one time. */
export interface Row {
  hit: Hit;
  /** Notes in the row: 1, or more for a chord. */
  size: number;
  /** Seconds one of the notes is held, 0 for taps. */
  hold: number;
}

interface Style {
  /** Most rows per second in a passage of average loudness. */
  density: number;
  /** How much a hit counts on a beat, on half a beat and anywhere else. */
  places: [number, number, number];
}

const STYLE: Record<ChartDifficulty, Style> = {
  Easy: { density: 1.6, places: [1, 0.35, 0.1] },
  Normal: { density: 2.9, places: [1, 0.55, 0.2] },
  Hard: { density: 4.7, places: [1, 0.65, 0.5] },
  Expert: { density: 6.8, places: [1, 0.8, 0.65] },
};

const DENSITY_WINDOW = 4;
/** Factors on the density. LOUD_DENSITY also keeps rows plus chords under meanNps. */
const QUIET_DENSITY = 0.55;
const LOUD_DENSITY = 1.2;
/** Sounds fade before they end, and a hold should not outlast what you hear. */
const AUDIBLE_SUSTAIN = 0.8;
/** Rows that share out their chords among themselves, and the part left in quiet ones. */
const CHORD_STRETCH = 32;
const QUIET_CHORDS = 0.5;

/** Takes the best hits first until every passage is as busy as it should be. */
export function pickHits(hits: Hit[], difficulty: ChartDifficulty, { rowGap, peakNps }: ChartLimits): Hit[] {
  const { density, places } = STYLE[difficulty];
  const score = ({ strength, step }: Hit) => strength * places[step % 4 === 0 ? 0 : step % 2 === 0 ? 1 : 2];
  const taken: number[] = [];
  return [...hits]
    .sort((a, b) => score(b) - score(a) || a.time - b.time)
    .filter(({ time, intensity }) => {
      const next = lowerBound(taken, time);
      if (time - taken[next - 1] < rowGap || taken[next] - time < rowGap) return false;
      const room = density * DENSITY_WINDOW * lerp(QUIET_DENSITY, LOUD_DENSITY, intensity);
      if (!hasRoom(taken, time, DENSITY_WINDOW, Math.round(room))) return false;
      if (!hasRoom(taken, time, PEAK_WINDOW, peakNps * PEAK_WINDOW)) return false;
      taken.splice(next, 0, time);
      return true;
    })
    .sort((a, b) => a.time - b.time);
}

/** Can one more note at `time` leave every window at `capacity` notes or less? */
function hasRoom(times: number[], time: number, window: number, capacity: number): boolean {
  const next = lowerBound(times, time);
  if (times[next + capacity - 1] - time < window) return false;
  for (let first = next - 1; first >= 0 && time - times[first] < window; first--) {
    if (times[first + capacity - 1] - times[first] < window) return false;
  }
  return true;
}

export function planRows(hits: Hit[], limits: ChartLimits, end: number): Row[] {
  const rows = hits.map((hit): Row => ({ hit, size: 1, hold: 0 }));
  addHolds(rows, limits, end);
  addChords(rows, limits);
  return rows;
}

/** The sounds that ring longest become holds, one at a time. */
function addHolds(rows: Row[], limits: ChartLimits, end: number): void {
  let left = Math.floor(limits.holdShare * rows.length);
  for (const i of bestFirst(rows, ({ hit }) => hit.sustain)) {
    if (left === 0) return;
    if (isHeld(rows, i, limits)) continue;
    const length = holdLength(rows, i, limits, end);
    if (length < limits.minHold) continue;
    rows[i].hold = length;
    left--;
  }
}

/** Longest hold that the sound and the following rows allow. */
function holdLength(rows: Row[], index: number, limits: ChartLimits, end: number): number {
  const { time, sustain } = rows[index].hit;
  let tail = Math.min(time + AUDIBLE_SUSTAIN * sustain, time + limits.maxHold, end);
  for (let i = index + 1; i < rows.length && rows[i].hit.time < tail + limits.releaseGap; i++) {
    const isTooFast = rows[i].hit.time - rows[i - 1].hit.time < limits.laneGap;
    if (isTooFast || rows[i].hold > 0) tail = Math.min(tail, rows[i].hit.time - limits.releaseGap);
  }
  return tail - time;
}

/** Is a lane still held, or only just released, when row `index` arrives? */
function isHeld(rows: Row[], index: number, { maxHold, releaseGap }: ChartLimits): boolean {
  const { time } = rows[index].hit;
  for (let i = index - 1; i >= 0 && time - rows[i].hit.time < maxHold + releaseGap; i--) {
    if (rows[i].hold > 0 && rows[i].hit.time + rows[i].hold + releaseGap > time) return true;
  }
  return false;
}

/** The strongest accents become chords, and the strongest of those the big ones.
 *  Every stretch of the song gets its part, a loud one more than a quiet one. */
function addChords(rows: Row[], limits: ChartLimits): void {
  const times = rows.map((row) => row.hit.time);
  for (let start = 0; start < rows.length; start += CHORD_STRETCH) {
    const stretch = rows.slice(start, start + CHORD_STRETCH);
    const share = stretch.reduce((sum, { hit }) => sum + lerp(QUIET_CHORDS, 1, hit.intensity), 0);
    let left = Math.floor(limits.chordShare * share);
    let bigOnesLeft = Math.floor(limits.bigChordShare * share);
    for (const offset of bestFirst(stretch, ({ hit }) => hit.strength * accentOf(hit.step))) {
      if (left === 0) break;
      const i = start + offset;
      const { time } = rows[i].hit;
      if (!hasTimeForBoth(rows, i, limits)) continue;
      // With a hold in the row, each hand gets one note at most.
      const size = bigOnesLeft > 0 && rows[i].hold === 0 ? limits.chordSize : 2;
      while (rows[i].size < size && hasRoom(times, time, PEAK_WINDOW, limits.peakNps * PEAK_WINDOW)) {
        times.splice(lowerBound(times, time), 0, time);
        rows[i].size++;
      }
      if (rows[i].size > 1) left--;
      if (rows[i].size > 2) bigOnesLeft--;
    }
  }
}

/** Are both hands free at row `index`, with no other row right next to it? */
function hasTimeForBoth(rows: Row[], index: number, limits: ChartLimits): boolean {
  const { time } = rows[index].hit;
  return !(time - rows[index - 1]?.hit.time < limits.handGap)
    && !(rows[index + 1]?.hit.time - time < limits.handGap)
    && !isHeld(rows, index, limits);
}

/** Bar lines come first, then the middle of the bar, the other beats, the rest. */
const accentOf = (step: number) => (step % 16 === 0 ? 1 : step % 8 === 0 ? 0.9 : step % 4 === 0 ? 0.8 : 0.6);

const bestFirst = (rows: Row[], score: (row: Row) => number): number[] =>
  rows.map((_, i) => i).sort((a, b) => score(rows[b]) - score(rows[a]) || a - b);
