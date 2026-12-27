// What counts as playable. chartGenerator.ts obeys these numbers and
// playability.ts checks the result against them.

export type ChartDifficulty = 'Easy' | 'Normal' | 'Hard' | 'Expert';
/** How many lanes a chart has. The left half belongs to the left hand. */
export type KeyMode = 4 | 6;
export type Lane = 0 | 1 | 2 | 3 | 4 | 5;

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
  /** Most notes in one row, and most of them for one hand. A hand needs a
   *  finger left over for the next row, so it never plays all of its lanes. */
  chordSize: number;
  handSize: number;
  /** Largest share of notes that are holds, of rows that are chords, and of
   *  rows that are chords of more than two notes. */
  holdShare: number;
  chordShare: number;
  bigChordShare: number;
}

export const DIFFICULTIES: ChartDifficulty[] = ['Easy', 'Normal', 'Hard', 'Expert'];

// 2 * rowGap >= handGap and 2 * handGap >= laneGap: with these two relations
// there is a free lane for every row, whatever came before it.
const FOUR_KEYS: Record<ChartDifficulty, ChartLimits> = {
  Easy: {
    rowGap: 0.3, handGap: 0.3, laneGap: 0.45, releaseGap: 0.4, minHold: 0.45, maxHold: 2.5,
    peakNps: 2.5, meanNps: 2, chordSize: 1, handSize: 1, holdShare: 0.2, chordShare: 0, bigChordShare: 0,
  },
  Normal: {
    rowGap: 0.18, handGap: 0.2, laneGap: 0.32, releaseGap: 0.3, minHold: 0.4, maxHold: 3,
    peakNps: 4.5, meanNps: 3.5, chordSize: 2, handSize: 1, holdShare: 0.2, chordShare: 0.12, bigChordShare: 0,
  },
  Hard: {
    rowGap: 0.11, handGap: 0.14, laneGap: 0.24, releaseGap: 0.22, minHold: 0.32, maxHold: 3,
    peakNps: 8, meanNps: 6, chordSize: 2, handSize: 1, holdShare: 0.22, chordShare: 0.18, bigChordShare: 0,
  },
  Expert: {
    rowGap: 0.08, handGap: 0.11, laneGap: 0.17, releaseGap: 0.17, minHold: 0.26, maxHold: 3,
    peakNps: 12, meanNps: 9, chordSize: 2, handSize: 1, holdShare: 0.25, chordShare: 0.24, bigChordShare: 0,
  },
};

// The hands are no faster with six keys, so the rhythm stays the same. What the
// third finger adds is chords: more of them, two notes in one hand, and three in all.
const SIX_KEYS: Record<ChartDifficulty, ChartLimits> = {
  Easy: FOUR_KEYS.Easy,
  Normal: { ...FOUR_KEYS.Normal, peakNps: 5, meanNps: 3.8, chordShare: 0.16 },
  Hard: {
    ...FOUR_KEYS.Hard,
    peakNps: 9.5, meanNps: 7.5, chordSize: 3, handSize: 2, chordShare: 0.28, bigChordShare: 0.06,
  },
  Expert: {
    ...FOUR_KEYS.Expert,
    peakNps: 15, meanNps: 12, chordSize: 3, handSize: 2, chordShare: 0.38, bigChordShare: 0.14,
  },
};

export const CHART_LIMITS: Record<KeyMode, Record<ChartDifficulty, ChartLimits>> = { 4: FOUR_KEYS, 6: SIX_KEYS };

export const PEAK_WINDOW = 2;
/** The player needs a moment to settle in before the first note. */
export const FIRST_NOTE_TIME = 0.8;
/** Notes, including hold tails, end this long before the audio does. */
export const END_MARGIN = 0.1;
/** Loudness, relative to the loudest moment, below which the song is silent. */
export const SILENCE_LEVEL = 0.02;
/** Per lane, and the shares as a multiple of an even one. Lane shares only mean
 *  something, and are only checked, on longer charts. */
export const LANE_BALANCE = { minNotes: 12, minShare: 0.48, maxShare: 1.68 };
