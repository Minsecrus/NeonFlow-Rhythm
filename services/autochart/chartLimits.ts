// What counts as playable. chartGenerator.ts obeys these numbers and
// playability.ts checks the result against them.

export type ChartDifficulty = 'Easy' | 'Normal' | 'Hard' | 'Expert';
export type Lane = 0 | 1 | 2 | 3;

export interface ChartNote {
  id: string;
  /** Seconds from the start of the audio. */
  time: number;
  column: Lane;
  /** Seconds, 0 for a tap. */
  duration: number;
}

export interface ChartLimits {
  /** Seconds between two rows (a row is all notes at one time). */
  rowGap: number;
  /** Seconds between two rows struck by the same hand. */
  handGap: number;
  /** Seconds between two notes in one lane. Rows are also at least this far
   *  apart while a hold is down, so that the free hand can play them alone. */
  laneGap: number;
  /** Seconds between the end of a hold and the next note in its lane. */
  releaseGap: number;
  minHold: number;
  maxHold: number;
  /** Notes per second over any PEAK_WINDOW, and over the whole song. */
  peakNps: number;
  meanNps: number;
  /** Largest share of notes that are holds, and of rows that are chords. */
  holdShare: number;
  chordShare: number;
}

export const DIFFICULTIES: ChartDifficulty[] = ['Easy', 'Normal', 'Hard', 'Expert'];

// 2 * rowGap >= handGap and 2 * handGap >= laneGap: with these two relations
// there is a free lane for every row, whatever came before it.
export const CHART_LIMITS: Record<ChartDifficulty, ChartLimits> = {
  Easy: {
    rowGap: 0.3, handGap: 0.3, laneGap: 0.45, releaseGap: 0.4, minHold: 0.45, maxHold: 2.5,
    peakNps: 2.5, meanNps: 2, holdShare: 0.2, chordShare: 0,
  },
  Normal: {
    rowGap: 0.18, handGap: 0.2, laneGap: 0.32, releaseGap: 0.3, minHold: 0.4, maxHold: 3,
    peakNps: 4.5, meanNps: 3.5, holdShare: 0.2, chordShare: 0.12,
  },
  Hard: {
    rowGap: 0.11, handGap: 0.14, laneGap: 0.24, releaseGap: 0.22, minHold: 0.32, maxHold: 3,
    peakNps: 8, meanNps: 6, holdShare: 0.22, chordShare: 0.18,
  },
  Expert: {
    rowGap: 0.08, handGap: 0.11, laneGap: 0.17, releaseGap: 0.17, minHold: 0.26, maxHold: 3,
    peakNps: 12, meanNps: 9, holdShare: 0.25, chordShare: 0.24,
  },
};

export const PEAK_WINDOW = 2;
/** The player needs a moment to settle in before the first note. */
export const FIRST_NOTE_TIME = 0.8;
/** Notes, including hold tails, end this long before the audio does. */
export const END_MARGIN = 0.1;
/** Loudness, relative to the loudest moment, below which the song is silent. */
export const SILENCE_LEVEL = 0.02;
/** Lane shares only mean something, and are only checked, on longer charts. */
export const LANE_BALANCE = { minNotes: 48, minShare: 0.12, maxShare: 0.42 };
