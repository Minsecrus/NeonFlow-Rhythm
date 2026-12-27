import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { accuracyOf, bestOf, chartKey, forgetSong, formatAccuracy, gradeOf, saveResult } from './records.ts';
import type { GameResult } from '../types.ts';

const run = (changes: Partial<GameResult>): GameResult =>
  ({ score: 1000, perfect: 8, good: 2, miss: 0, total: 10, maxCombo: 10, ...changes });

const useStorage = (storage: Partial<Storage>) =>
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });

const fakeStorage = (content = new Map<string, string>()): Partial<Storage> => ({
  getItem: (key) => content.get(key) ?? null,
  setItem: (key, value) => void content.set(key, value),
});

const id = { song: 'song.mp3', chart: chartKey(6, 'Hard') };

describe('accuracy and grades', () => {
  test('a good hit is worth half, a missing note nothing', () => {
    assert.equal(accuracyOf(run({ perfect: 10, good: 0 })), 1);
    assert.equal(accuracyOf(run({ perfect: 5, good: 4 })), 0.7);
    assert.equal(accuracyOf(run({ perfect: 0, good: 0, total: 0 })), 0);
  });

  test('grades start exactly at their limit', () => {
    assert.deepEqual([1, 0.95, 0.9499, 0.9, 0.8, 0.7, 0.69, 0].map(gradeOf), ['S', 'S', 'A', 'A', 'B', 'C', 'D', 'D']);
  });

  test('only a flawless run reads 100%', () => {
    assert.equal(formatAccuracy(1), '100.00%');
    assert.equal(formatAccuracy(0.99999), '99.99%');
    assert.equal(formatAccuracy(0.57), '57.00%');
  });
});

describe('records', () => {
  beforeEach(() => useStorage(fakeStorage()));

  test('the first run becomes the record', () => {
    assert.equal(saveResult(id, run({})), null);
    assert.deepEqual(bestOf(id), { score: 1000, accuracy: 0.9, fullCombo: true });
  });

  test('score, accuracy and full combo are kept separately', () => {
    saveResult(id, run({}));
    const previous = saveResult(id, run({ score: 900, perfect: 9, good: 0, miss: 1 }));
    assert.equal(previous?.score, 1000);
    saveResult(id, run({ score: 2000, perfect: 5, good: 4, miss: 1 }));
    assert.deepEqual(bestOf(id), { score: 2000, accuracy: 0.9, fullCombo: true });
  });

  test('keys, difficulty and tempo have records of their own', () => {
    saveResult(id, run({}));
    for (const chart of [chartKey(4, 'Hard'), chartKey(6, 'Expert'), chartKey(6, 'Hard', 2)]) {
      assert.equal(bestOf({ ...id, chart }), null);
    }
  });

  test('a run without a single hit is not a record', () => {
    saveResult(id, run({ score: 0, perfect: 0, good: 0, miss: 10 }));
    assert.equal(bestOf(id), null);
  });

  test('a removed song takes only its own records along', () => {
    const other = { ...id, song: 'other.mp3' };
    saveResult(id, run({}));
    saveResult(other, run({}));
    forgetSong(id.song);
    assert.equal(bestOf(id), null);
    assert.equal(bestOf(other)?.score, 1000);
  });

  test('blocked or broken storage does not stop the game', () => {
    const deny = () => { throw new Error('denied'); };
    for (const storage of [{ getItem: deny, setItem: deny }, fakeStorage(new Map([['neonflow.records', '{oops']]))]) {
      useStorage(storage);
      assert.equal(bestOf(id), null);
      assert.equal(saveResult(id, run({})), null);
    }
  });
});
