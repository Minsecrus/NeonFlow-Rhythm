// Gives every row its lanes: comfortable for the hands, and following the melody.

import type { ChartLimits, ChartNote, KeyMode, Lane } from './chartLimits.ts';
import { hash01, ramp } from './chartMath.ts';
import type { Row } from './chartRows.ts';

const COST = {
  sameLane: 2.5,
  /** Three fingers roll more easily than two. */
  sameHand: { 4: 1.6, 6: 1 },
  /** Two notes for one hand while the other one rests. */
  handChord: 1.2,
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
  /** Ideal lane, from 0 to the last one, for the pitch among its neighbours. */
  lane: number;
  /** 0 = the pitch stays the same and has no say, 1 = clear movement. */
  weight: number;
}

/** What the fingers have done so far, with an entry per lane. */
interface Hands {
  keys: KeyMode;
  lastStrike: number[];
  holdEnd: number[];
  counts: number[];
  previous: { lanes: Lane[]; time: number } | null;
  melody: { lane: Lane; pitch: number } | null;
}

export function assignLanes(rows: Row[], limits: ChartLimits, keys: KeyMode, seed: number): ChartNote[] {
  const hands: Hands = {
    keys,
    lastStrike: new Array<number>(keys).fill(-Infinity),
    holdEnd: new Array<number>(keys).fill(-Infinity),
    counts: new Array<number>(keys).fill(0),
    previous: null,
    melody: null,
  };
  const laneSets = Array.from({ length: limits.chordSize }, (_, i) => laneSetsOf(i + 1, keys, limits.handSize));
  const notes: ChartNote[] = [];
  const rhythms = barRhythms(rows);
  // Bars with the same rhythm get the same lanes, unless the melody objects.
  const habits = new Map<string, Lane[]>();

  rows.forEach((row, i) => {
    const contour = contourAt(rows, i, keys);
    const step = row.hit.step & 15;
    const place = `${rhythms.get(barOf(row))}:${step}`;
    const habit = habits.get(place);
    const costs = lanesOf(keys).map((lane) => laneCost(lane, row, contour, hands)
      + (!habit || habit.includes(lane) ? 0 : COST.newHabit)
      + COST.jitter * hash01(seed, step, lane));

    const choice = chooseLanes(row, laneSets, hands, limits, costs);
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

const lanesOf = (keys: KeyMode) => Array.from({ length: keys }, (_, lane) => lane as Lane);
const isLeft = (lane: Lane, keys: KeyMode) => lane < keys / 2;

const partnersOf = (keys: KeyMode): Lane[][] => lanesOf(keys).map((lane) =>
  lanesOf(keys).filter((other) => other !== lane && isLeft(other, keys) === isLeft(lane, keys)));
/** For each lane, the other lanes of the same hand. */
const PARTNERS: Record<KeyMode, Lane[][]> = { 4: partnersOf(4), 6: partnersOf(6) };

/** Every way to play `size` notes at once with at most `handSize` in one hand. */
function laneSetsOf(size: number, keys: KeyMode, handSize: number): Lane[][] {
  let sets: Lane[][] = [[]];
  for (let i = 0; i < size; i++) {
    sets = sets.flatMap((lanes) => lanesOf(keys)
      .filter((lane) => lane > (lanes.at(-1) ?? -1))
      .map((lane) => [...lanes, lane]));
  }
  return sets.filter((lanes) => {
    const left = lanes.filter((lane) => isLeft(lane, keys)).length;
    return left <= handSize && size - left <= handSize;
  });
}

/** Cheapest playable lanes, the held one first. Gives up the hold, then the
 *  chord note by note, before it gives up the row. */
function chooseLanes(row: Row, laneSets: Lane[][][], hands: Hands, limits: ChartLimits, costs: number[]) {
  const { keys } = hands;
  const free = lanesOf(keys).map((lane) => isPlayable(lane, row.hit.time, hands, limits));
  const smaller = Array.from({ length: row.size }, (_, i) => ({ size: row.size - i, hold: 0 }));
  for (const { size, hold } of [{ size: row.size, hold: row.hold }, ...smaller]) {
    let best: { lanes: Lane[]; cost: number } | null = null;
    for (const set of laneSets[size - 1]) {
      if (!set.every((lane) => free[lane])) continue;
      const isHandChord = size === 2 && isLeft(set[0], keys) === isLeft(set[1], keys);
      if (isHandChord && hold > 0) continue; // A hand that holds does nothing else.
      const cost = set.reduce<number>((sum, lane) => sum + costs[lane], isHandChord ? COST.handChord : 0);
      if (!best || cost < best.cost) best = { lanes: [...set].sort((a, b) => costs[a] - costs[b]), cost };
    }
    if (best) return { hold, lanes: best.lanes };
  }
  return null;
}

function isPlayable(lane: Lane, time: number, { keys, lastStrike, holdEnd }: Hands, limits: ChartLimits): boolean {
  return time - lastStrike[lane] >= limits.laneGap
    && time - holdEnd[lane] >= limits.releaseGap
    && PARTNERS[keys][lane].every((partner) =>
      time - lastStrike[partner] >= limits.handGap && time - holdEnd[partner] >= SWITCH_GAP);
}

function laneCost(lane: Lane, { hit, hold }: Row, contour: Contour, { keys, counts, previous, melody }: Hands): number {
  const partners = PARTNERS[keys][lane];
  const total = counts.reduce((sum, count) => sum + count, 0);
  const ownHand = partners.reduce((sum, partner) => sum + counts[partner], counts[lane]);
  // While this hand holds the other one plays on, so a hold evens that hand out.
  const count = hold > 0 ? (total - ownHand) / (keys / 2) : counts[lane];
  const surplus = (count / Math.max(1, total) - 1 / keys) * (keys / 4);
  // Cubed: hardly felt near balance, a wall long before a lane runs dry.
  let cost = COST.imbalance * (10 * surplus) ** 3 * ramp(total, 0, 48)
    + (COST.offPitch * contour.weight * Math.abs(lane - contour.lane)) / (keys - 1);

  const gap = previous ? hit.time - previous.time : Infinity;
  if (previous?.lanes.includes(lane)) cost += COST.sameLane * ramp(gap, 0.9, 0.3);
  else if (partners.some((partner) => previous?.lanes.includes(partner))) cost += COST.sameHand[keys] * ramp(gap, 0.6, 0.12);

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
function contourAt(rows: Row[], index: number, keys: KeyMode): Contour {
  const { pitch } = rows[index].hit;
  const pitches = rows.slice(Math.max(0, index - CONTOUR_REACH), index + CONTOUR_REACH + 1)
    .filter((row) => !row.hit.isBass).map((row) => row.hit.pitch);
  const below = pitches.filter((other) => other < pitch).length;
  const above = pitches.filter((other) => other > pitch).length;
  return {
    lane: below + above > 0 ? ((keys - 1) * below) / (below + above) : (keys - 1) / 2,
    weight: pitches.length > 0 ? ramp(Math.max(...pitches) - Math.min(...pitches), 0.04, 0.15) : 0,
  };
}
