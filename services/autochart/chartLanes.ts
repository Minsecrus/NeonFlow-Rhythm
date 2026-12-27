// Gives every row its lanes: comfortable for the hands, and following the melody.

import type { ChartLimits, ChartNote, Lane } from './chartLimits.ts';
import { hash01, ramp } from './chartMath.ts';
import type { Row } from './chartRows.ts';

const SINGLES: Lane[][] = [[0], [1], [2], [3]];
/** One lane for each hand: comfortable at any speed. */
const CHORDS: Lane[][] = [[0, 3], [1, 2], [0, 2], [1, 3]];

const COST = {
  sameLane: 2.5,
  sameHand: 1.6,
  offPitch: 2,
  wrongDirection: 2,
  newHabit: 2,
  imbalance: 4,
  jitter: 0.3,
};

const SAME_PITCH = 0.03;
/** Neighbours on each side that a pitch is compared with. */
const CONTOUR_REACH = 6;
/** Seconds a hand needs between letting go of a hold and playing its other lane. */
const SWITCH_GAP = 0.01;

interface Contour {
  /** Ideal lane 0..3 for the pitch among its neighbours. */
  lane: number;
  /** 0 = the pitch stays the same and has no say, 1 = clear movement. */
  weight: number;
}

/** What the fingers have done so far. */
interface Hands {
  lastStrike: number[];
  holdEnd: number[];
  counts: number[];
  previous: { lanes: Lane[]; time: number } | null;
  melody: { lane: Lane; pitch: number } | null;
}

export function assignLanes(rows: Row[], limits: ChartLimits, seed: number): ChartNote[] {
  const hands: Hands = {
    lastStrike: [-Infinity, -Infinity, -Infinity, -Infinity],
    holdEnd: [-Infinity, -Infinity, -Infinity, -Infinity],
    counts: [0, 0, 0, 0],
    previous: null,
    melody: null,
  };
  const notes: ChartNote[] = [];
  const rhythms = barRhythms(rows);
  // Bars with the same rhythm get the same lanes, unless the melody objects.
  const habits = new Map<string, Lane[]>();

  rows.forEach((row, i) => {
    const contour = contourAt(rows, i);
    const step = row.hit.step & 15;
    const place = `${rhythms.get(barOf(row))}:${step}`;
    const habit = habits.get(place);
    const costOf = (lane: Lane) => laneCost(lane, row, contour, hands)
      + (!habit || habit.includes(lane) ? 0 : COST.newHabit)
      + COST.jitter * hash01(seed, step, lane);

    const choice = chooseLanes(row, hands, limits, costOf);
    if (!choice) return;
    const { lanes, hold } = choice;
    if (!habit || habit.length < lanes.length) habits.set(place, lanes);
    strike(hands, row, lanes, hold);
    lanes.forEach((column, k) => {
      notes.push({ id: `auto-${notes.length}`, time: row.hit.time, column, duration: k === 0 ? hold : 0 });
    });
  });
  return notes;
}

const barOf = ({ hit }: Row) => hit.step >> 4;

/** The steps played in every bar, as a key for bars that share a rhythm. */
function barRhythms(rows: Row[]): Map<number, string> {
  const rhythms = new Map<number, string>();
  for (const row of rows) rhythms.set(barOf(row), `${rhythms.get(barOf(row)) ?? ''} ${row.hit.step & 15}`);
  return rhythms;
}

/** Cheapest playable lanes, the held one first. Gives up the hold, then the
 *  chord, before it gives up the row. */
function chooseLanes(row: Row, hands: Hands, limits: ChartLimits, costOf: (lane: Lane) => number) {
  const sets = row.isChord ? CHORDS : SINGLES;
  for (const wish of [{ sets, hold: row.hold }, { sets, hold: 0 }, { sets: SINGLES, hold: 0 }]) {
    const options = wish.sets
      .filter((lanes) => lanes.every((lane) => isPlayable(lane, row.hit.time, hands, limits)))
      .map((lanes) => ({
        lanes: [...lanes].sort((a, b) => costOf(a) - costOf(b)),
        cost: lanes.reduce<number>((sum, lane) => sum + costOf(lane), 0),
      }));
    if (options.length > 0) return { hold: wish.hold, lanes: options.sort((a, b) => a.cost - b.cost)[0].lanes };
  }
  return null;
}

const partnerOf = (lane: Lane) => (lane ^ 1) as Lane;

function isPlayable(lane: Lane, time: number, { lastStrike, holdEnd }: Hands, limits: ChartLimits): boolean {
  const partner = partnerOf(lane);
  return time - lastStrike[lane] >= limits.laneGap
    && time - lastStrike[partner] >= limits.handGap
    && time - holdEnd[lane] >= limits.releaseGap
    && time - holdEnd[partner] >= SWITCH_GAP;
}

function laneCost(lane: Lane, { hit, hold }: Row, contour: Contour, { counts, previous, melody }: Hands): number {
  const total = counts[0] + counts[1] + counts[2] + counts[3];
  // While this hand holds the other one plays on, so a hold evens that hand out.
  const count = hold > 0 ? (total - counts[lane] - counts[partnerOf(lane)]) / 2 : counts[lane];
  const surplus = count / Math.max(1, total) - 0.25;
  // Cubed: hardly felt near balance, a wall long before a lane runs dry.
  let cost = COST.imbalance * (10 * surplus) ** 3 * ramp(total, 0, 48)
    + (COST.offPitch * contour.weight * Math.abs(lane - contour.lane)) / 3;

  const gap = previous ? hit.time - previous.time : Infinity;
  if (previous?.lanes.includes(lane)) cost += COST.sameLane * ramp(gap, 0.9, 0.3);
  else if (previous?.lanes.includes(partnerOf(lane))) cost += COST.sameHand * ramp(gap, 0.6, 0.12);

  const rise = melody && !hit.isBass ? hit.pitch - melody.pitch : 0;
  const isWrongWay = Math.abs(rise) > SAME_PITCH && Math.sign(lane - melody!.lane) !== Math.sign(rise);
  return cost + (isWrongWay ? COST.wrongDirection * contour.weight : 0);
}

function strike(hands: Hands, { hit }: Row, lanes: Lane[], hold: number): void {
  for (const lane of lanes) {
    hands.lastStrike[lane] = hit.time;
    hands.counts[lane]++;
  }
  if (hold > 0) hands.holdEnd[lanes[0]] = hit.time + hold;
  hands.previous = { lanes, time: hit.time };
  if (!hit.isBass) hands.melody = { lane: lanes[0], pitch: hit.pitch };
}

/** Compares a pitch with the melody around it; bass hits would drown that out. */
function contourAt(rows: Row[], index: number): Contour {
  const { pitch } = rows[index].hit;
  const pitches = rows.slice(Math.max(0, index - CONTOUR_REACH), index + CONTOUR_REACH + 1)
    .filter((row) => !row.hit.isBass).map((row) => row.hit.pitch);
  const below = pitches.filter((other) => other < pitch).length;
  const above = pitches.filter((other) => other > pitch).length;
  return {
    lane: below + above > 0 ? (3 * below) / (below + above) : 1.5,
    weight: pitches.length > 0 ? ramp(Math.max(...pitches) - Math.min(...pitches), 0.04, 0.15) : 0,
  };
}
