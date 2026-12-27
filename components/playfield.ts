import type { KeyMode } from '../types';

/** Where the lanes are on the canvas, in CSS pixels. Drawing and touch input share it, so they always agree. */
export interface Playfield {
  lanes: KeyMode;
  trackX: number;
  trackWidth: number;
  columnWidth: number;
  noteWidth: number;
  hitLineY: number;
  speedScale: number; // Multiplies the approach rate
}

const NOTE_GAP = 10;

const LANE_WIDTH: Record<KeyMode, number> = { 4: 80, 6: 68 };
const HIT_LINE_OFFSET = 100;

// Touch: lanes as wide as thumbs need, and a line high enough that thumbs do not cover the notes
const TOUCH_TRACK_WIDTH = 560;
const TOUCH_EDGE_MARGIN = 8; // Browsers use swipes from the very edge to go back
const TOUCH_HIT_LINE_HEIGHT = 0.2; // Of the canvas height
const TOUCH_MIN_HIT_LINE_OFFSET = 90;
const TOUCH_MAX_HIT_LINE_OFFSET = 180;
const TOUCH_FULL_SPEED_DISTANCE = 600; // A phone on its side has less room above the line, so notes slow down to stay readable

export const layOutPlayfield = (width: number, height: number, isTouch: boolean, lanes: KeyMode): Playfield => {
  const trackWidth = isTouch
    ? Math.min(width - TOUCH_EDGE_MARGIN * 2, TOUCH_TRACK_WIDTH)
    : Math.min(width, LANE_WIDTH[lanes] * lanes);
  const hitLineOffset = isTouch
    ? Math.min(TOUCH_MAX_HIT_LINE_OFFSET, Math.max(TOUCH_MIN_HIT_LINE_OFFSET, height * TOUCH_HIT_LINE_HEIGHT))
    : HIT_LINE_OFFSET;
  const columnWidth = trackWidth / lanes;
  const hitLineY = height - hitLineOffset;

  return {
    lanes,
    trackX: (width - trackWidth) / 2,
    trackWidth,
    columnWidth,
    noteWidth: columnWidth - NOTE_GAP,
    hitLineY,
    speedScale: isTouch ? Math.min(1, hitLineY / TOUCH_FULL_SPEED_DISTANCE) : 1,
  };
};

/** The lane under a point. Beside the track it is the nearest one, so a thumb that strays still counts. */
export const laneAt = ({ lanes, trackX, columnWidth }: Playfield, x: number): number =>
  Math.max(0, Math.min(lanes - 1, Math.floor((x - trackX) / columnWidth)));
