// Turns an AudioAnalysis into a playable chart for 4 or 6 keys. Pure and deterministic:
// the same analysis and options always give the same notes.
//
// onsets -> hits worth playing (chartHits) -> rows with chords and holds
// (chartRows) -> lanes (chartLanes)

import type { AudioAnalysis } from './contract.ts';
import { findHits } from './chartHits.ts';
import type { Hit } from './chartHits.ts';
import { assignLanes } from './chartLanes.ts';
import { CHART_LIMITS, DIFFICULTIES, END_MARGIN } from './chartLimits.ts';
import type { ChartDifficulty, ChartNote, KeyMode } from './chartLimits.ts';
import { pickHits, planRows } from './chartRows.ts';

export type { ChartDifficulty };

export function generateChart(
  analysis: AudioAnalysis,
  { difficulty, seed = 1, keys = 4 }: { difficulty: ChartDifficulty; seed?: number; keys?: KeyMode },
): ChartNote[] {
  const limits = CHART_LIMITS[keys];
  // Each difficulty picks from the hits of the next harder one, so Easy is the
  // same chart with less in it rather than a different one.
  const picks = new Map<ChartDifficulty, Hit[]>();
  let pool = findHits(analysis);
  for (const level of [...DIFFICULTIES].reverse()) {
    pool = pickHits(pool, level, limits[level]);
    picks.set(level, pool);
  }

  // Extra rows can leave no room for a chord, so in sparse songs a harder chart
  // may come out a note short. Its easier version is legal there and not smaller.
  let chart: ChartNote[] = [];
  for (const level of DIFFICULTIES.slice(0, DIFFICULTIES.indexOf(difficulty) + 1)) {
    const rows = planRows(picks.get(level)!, limits[level], analysis.duration - END_MARGIN);
    const candidate = assignLanes(rows, limits[level], keys, seed);
    if (candidate.length >= chart.length) chart = candidate;
  }
  return chart;
}
