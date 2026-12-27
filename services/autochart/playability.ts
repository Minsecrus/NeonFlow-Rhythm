// Independent referee for generated charts. It shares the limits with the
// generator but none of its code, and works from the finished notes only.

import type { AudioAnalysis } from './contract.ts';
import { CHART_LIMITS, END_MARGIN, FIRST_NOTE_TIME, LANE_BALANCE, PEAK_WINDOW, SILENCE_LEVEL } from './chartLimits.ts';
import type { ChartDifficulty, ChartLimits, ChartNote, KeyMode } from './chartLimits.ts';

export interface ChartStats {
  notes: number;
  /** Notes per second over the whole song, and in the busiest PEAK_WINDOW. */
  meanNps: number;
  peakNps: number;
  /** Share of notes that are holds, of rows with more than one note, and with more than two. */
  holdShare: number;
  chordShare: number;
  bigChordShare: number;
  laneShares: number[];
}

/** Rounding slack for sums of times. */
const EPSILON = 1e-6;
/** No note is further than this from the attack it stands for. */
const MAX_SOUND_OFFSET = 0.01;
/** The loudness envelope is smoothed, so an attack shows up in it a bit late. */
const ENVELOPE_DELAY = 0.15;

const tailOf = (note: ChartNote) => note.time + note.duration;
const handOf = (note: ChartNote, keys: KeyMode) => Math.floor(note.column / (keys / 2));
const at = (time: number) => `at ${time.toFixed(3)}s`;

export function validateChart(
  notes: ChartNote[], analysis: AudioAnalysis, difficulty: ChartDifficulty, keys: KeyMode = 4,
): { violations: string[]; stats: ChartStats } {
  const limits = CHART_LIMITS[keys][difficulty];
  const rows = groupRows(notes);
  const stats = measure(notes, rows, analysis.duration, keys);
  const violations = [
    ...checkShape(notes, analysis.duration, keys),
    ...checkRows(rows, limits, keys),
    ...checkFingers(notes, limits, keys),
    ...checkHolds(notes, limits, keys),
    ...checkTotals(stats, limits),
    ...checkSound(notes, analysis),
  ];
  return { violations, stats };
}

function groupRows(notes: ChartNote[]): ChartNote[][] {
  const rows: ChartNote[][] = [];
  for (const note of notes) {
    const row = rows[rows.length - 1];
    if (row?.[0].time === note.time) row.push(note);
    else rows.push([note]);
  }
  return rows;
}

function measure(notes: ChartNote[], rows: ChartNote[][], duration: number, keys: KeyMode): ChartStats {
  let busiest = 0;
  let first = 0;
  notes.forEach((note, i) => {
    while (note.time - notes[first].time >= PEAK_WINDOW - EPSILON) first++;
    busiest = Math.max(busiest, i - first + 1);
  });
  const share = (count: number, total: number) => count / Math.max(1, total);
  return {
    notes: notes.length,
    meanNps: notes.length === 0 ? 0 : notes.length / duration,
    peakNps: busiest / PEAK_WINDOW,
    holdShare: share(notes.filter((note) => note.duration > 0).length, notes.length),
    chordShare: share(rows.filter((row) => row.length > 1).length, rows.length),
    bigChordShare: share(rows.filter((row) => row.length > 2).length, rows.length),
    laneShares: Array.from({ length: keys }, (_, lane) => share(notes.filter((note) => note.column === lane).length, notes.length)),
  };
}

function checkShape(notes: ChartNote[], duration: number, keys: KeyMode): string[] {
  const problems: string[] = [];
  if (new Set(notes.map((note) => note.id)).size < notes.length) problems.push('duplicate note ids');
  notes.forEach((note, i) => {
    if (!Number.isFinite(note.time) || !(note.duration >= 0)) problems.push(`note ${i} has a bad time or duration`);
    if (!Number.isInteger(note.column) || note.column < 0 || note.column >= keys) problems.push(`note ${i} has lane ${note.column}`);
    if (i > 0 && note.time < notes[i - 1].time) problems.push(`out of order ${at(note.time)}`);
    if (note.time < FIRST_NOTE_TIME - EPSILON) problems.push(`before the player is ready ${at(note.time)}`);
    if (tailOf(note) > duration - END_MARGIN + EPSILON) problems.push(`runs past the end ${at(note.time)}`);
  });
  return problems;
}

function checkRows(rows: ChartNote[][], limits: ChartLimits, keys: KeyMode): string[] {
  const problems: string[] = [];
  rows.forEach((row, i) => {
    const { time } = row[0];
    if (row.length > limits.chordSize) problems.push(`${row.length} notes in one row ${at(time)}`);
    for (const hand of [0, 1]) {
      const count = row.filter((note) => handOf(note, keys) === hand).length;
      if (count > limits.handSize) problems.push(`${count} notes for one hand ${at(time)}`);
    }
    if (new Set(row.map((note) => note.column)).size < row.length) problems.push(`doubled lane ${at(time)}`);
    if (i > 0 && time - rows[i - 1][0].time < limits.rowGap - EPSILON) problems.push(`rows too close ${at(time)}`);
  });
  return problems;
}

/** Gaps between notes in the same lane and between strikes of the same hand. */
function checkFingers(notes: ChartNote[], limits: ChartLimits, keys: KeyMode): string[] {
  const problems: string[] = [];
  const lastInLane = new Map<number, ChartNote>();
  const lastOfHand = new Map<number, ChartNote>();
  for (const note of notes) {
    const before = lastInLane.get(note.column);
    if (before && note.time - before.time < limits.laneGap - EPSILON) problems.push(`jack ${at(note.time)}`);
    if (before && before.duration > 0 && note.time - tailOf(before) < limits.releaseGap - EPSILON) {
      problems.push(`lane still held or just released ${at(note.time)}`);
    }
    const gap = note.time - (lastOfHand.get(handOf(note, keys))?.time ?? -Infinity);
    if (gap > 0 && gap < limits.handGap - EPSILON) problems.push(`hand too fast ${at(note.time)}`);
    lastInLane.set(note.column, note);
    lastOfHand.set(handOf(note, keys), note);
  }
  return problems;
}

/** One hold at a time, and what the other hand plays meanwhile. */
function checkHolds(notes: ChartNote[], limits: ChartLimits, keys: KeyMode): string[] {
  const problems: string[] = [];
  for (const hold of notes) {
    if (hold.duration === 0) continue;
    if (hold.duration < limits.minHold - EPSILON) problems.push(`hold too short ${at(hold.time)}`);
    if (hold.duration > limits.maxHold + EPSILON) problems.push(`hold too long ${at(hold.time)}`);
    let previous = hold.time;
    for (const note of notes.slice(notes.findIndex((other) => other.time === hold.time))) {
      if (note === hold) continue;
      if (note.time > tailOf(hold) + EPSILON) break;
      if (note.duration > 0) problems.push(`two holds at once ${at(note.time)}`);
      if (handOf(note, keys) === handOf(hold, keys)) problems.push(`holding hand has to play ${at(note.time)}`);
      if (note.time > previous && note.time - previous < limits.laneGap - EPSILON) {
        problems.push(`too fast for the free hand ${at(note.time)}`);
      }
      previous = note.time;
    }
  }
  return problems;
}

function checkTotals({ notes, laneShares, ...stats }: ChartStats, limits: ChartLimits): string[] {
  const problems: string[] = [];
  for (const key of ['meanNps', 'peakNps', 'holdShare', 'chordShare', 'bigChordShare'] as const) {
    if (stats[key] > limits[key] + EPSILON) problems.push(`${key} ${stats[key].toFixed(3)} is over ${limits[key]}`);
  }
  laneShares.forEach((share, lane) => {
    if (notes < LANE_BALANCE.minNotes * laneShares.length) return;
    const ofEven = share * laneShares.length;
    if (ofEven >= LANE_BALANCE.minShare && ofEven <= LANE_BALANCE.maxShare) return;
    problems.push(`lane ${lane} has ${(share * 100).toFixed(0)}% of the notes`);
  });
  return problems;
}

/** Every note needs an attack to stand for, and none may fall into silence. */
function checkSound(notes: ChartNote[], { onsets, energy: { hop, values } }: AudioAnalysis): string[] {
  const problems: string[] = [];
  const peak = values.reduce((max, value) => Math.max(max, value), 0);
  let next = 0;
  for (const { time } of notes) {
    while (next < onsets.length && onsets[next].time < time - MAX_SOUND_OFFSET) next++;
    if (!(onsets[next]?.time <= time + MAX_SOUND_OFFSET)) problems.push(`note without a sound ${at(time)}`);
    const heard = values.slice(Math.floor(time / hop), Math.floor((time + ENVELOPE_DELAY) / hop) + 1);
    if (peak > 0 && Math.max(...heard) < SILENCE_LEVEL * peak) problems.push(`note in silence ${at(time)}`);
  }
  return problems;
}
