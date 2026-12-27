import type { BestRecord, GameResult, Grade, KeyMode, RecordId } from '../types';

const STORAGE_KEY = 'neonflow.records';

const GOOD_WEIGHT = 0.5;
const GRADES: [Grade, number][] = [['S', 0.95], ['A', 0.9], ['B', 0.8], ['C', 0.7]];

/** Chart records of each song. */
type Records = Record<string, Record<string, BestRecord>>;

/** 0..1. Notes that were never reached count as missed. */
export const accuracyOf = ({ perfect, good, total }: Pick<GameResult, 'perfect' | 'good' | 'total'>): number =>
  total > 0 ? (perfect + GOOD_WEIGHT * good) / total : 0;

export const gradeOf = (accuracy: number): Grade => GRADES.find(([, least]) => accuracy >= least)?.[0] ?? 'D';

/** Rounded down, so that only a flawless run reads 100%. */
export const formatAccuracy = (accuracy: number): string => `${(Math.floor(accuracy * 10000 + 1e-6) / 100).toFixed(2)}%`;

/**
 * Names a chart within its song. The tempo is part of it because it changes how many notes there are.
 * The pattern seed is not, because it only moves notes to other lanes.
 */
export const chartKey = (keys: KeyMode, difficulty: string, tempoFactor = 1): string =>
  `${keys}K ${difficulty} ${tempoFactor}x`;

const load = (): Records => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
  } catch {
    return {}; // Storage blocked or corrupted
  }
};

const store = (records: Records) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Storage blocked or full: the run is still shown, just not remembered
  }
};

export const bestOf = ({ song, chart }: RecordId): BestRecord | null => load()[song]?.[chart] ?? null;

/** Keeps the best of every value, also when they come from different runs. Returns the record as it was before. */
export const saveResult = ({ song, chart }: RecordId, result: GameResult): BestRecord | null => {
  const records = load();
  const previous = records[song]?.[chart] ?? null;
  if (result.score === 0) return previous; // Nobody played

  records[song] = {
    ...records[song],
    [chart]: {
      score: Math.max(result.score, previous?.score ?? 0),
      accuracy: Math.max(accuracyOf(result), previous?.accuracy ?? 0),
      fullCombo: result.miss === 0 || (previous?.fullCombo ?? false),
    },
  };
  store(records);
  return previous;
};

export const forgetSong = (song: string) => {
  const { [song]: _, ...others } = load();
  store(others);
};
