import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { analyzeAudio } from './analyze.ts';
import type { AudioAnalysis } from './contract.ts';

const BPM = 126;
const BEAT = 60 / BPM;
const FIRST_BEAT = 0.31;

interface Clip {
  samples: Float32Array;
  rate: number;
  beats: number[];
  attacks: number[];
}

/** A drum loop from decaying tones: thud, tick, crack, tick; each sound starts at full level. */
function drumLoop(seconds: number, rate = 44100): Clip {
  const clip: Clip = { samples: new Float32Array(Math.round(seconds * rate)), rate, beats: [], attacks: [] };
  const strike = (time: number, hz: number, level: number, decay: number): void => {
    const first = Math.round(time * rate);
    for (let i = first; i < clip.samples.length; i++) {
      const t = (i - first) / rate;
      clip.samples[i] += level * Math.exp(-t / decay) * Math.cos(2 * Math.PI * hz * t);
    }
  };
  for (let half = 0; FIRST_BEAT + (half * BEAT) / 2 < seconds - 0.1; half++) {
    const time = FIRST_BEAT + (half * BEAT) / 2;
    clip.attacks.push(time);
    if (half % 2 === 0) clip.beats.push(time);
    if (half % 4 === 0) strike(time, 90, 0.6, 0.06);
    else if (half % 4 === 2) [900, 1700, 3100].forEach((hz) => strike(time, hz, 0.2, 0.04));
    else strike(time, 3700, 0.1, 0.015);
  }
  return clip;
}

const nearest = (values: number[], target: number): number =>
  values.reduce((best, value) => (Math.abs(value - target) < Math.abs(best - target) ? value : best), Infinity);

const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1];

function assertContract(analysis: AudioAnalysis, seconds: number): void {
  const { duration, bpm, confidence, beats, downbeat, onsets, energy } = analysis;
  const inside = (time: number): boolean => time >= 0 && time <= duration;
  const isUnit = (value: number): boolean => value >= 0 && value <= 1;
  const rises = (times: number[]): boolean => times.every((time, i) => i === 0 || time > times[i - 1]);
  assert.ok(Math.abs(duration - seconds) < 1e-3, `duration ${duration}`);
  assert.ok(bpm > 0 && Number.isFinite(bpm), `bpm ${bpm}`);
  assert.ok(isUnit(confidence), `confidence ${confidence}`);
  assert.ok(beats.every(inside) && rises(beats), 'beats');
  assert.ok(beats[0] < 120 / bpm && beats[beats.length - 1] > duration - 120 / bpm, 'beats cover the song');
  assert.ok([0, 1, 2, 3].includes(downbeat), `downbeat ${downbeat}`);
  assert.ok(rises(onsets.map(({ time }) => time)), 'onset order');
  for (const { time, strength, low, mid, high, pitch, sustain } of onsets) {
    assert.ok(inside(time) && [strength, low, mid, high, pitch].every(isUnit) && sustain >= 0, `onset at ${time}`);
    assert.ok(Math.abs(low + mid + high - 1) < 1e-3, `band shares at ${time}`);
  }
  assert.ok(energy.hop > 0 && energy.values.length > 0 && energy.values.every(isUnit), 'energy');
}

describe('a drum loop', () => {
  const clip = drumLoop(4);
  const analysis = analyzeAudio(clip.samples, clip.rate);

  test('keeps the contract', () => assertContract(analysis, 4));

  test('has the right tempo', () => assert.ok(Math.abs(analysis.bpm - BPM) < 0.5, `${analysis.bpm} bpm`));

  test('has its beats on the thuds and cracks, not on the ticks', () => {
    for (const beat of clip.beats) {
      const error = nearest(analysis.beats, beat) - beat;
      assert.ok(Math.abs(error) < 0.01, `beat at ${beat.toFixed(3)} is off by ${error.toFixed(3)}`);
    }
  });

  test('has every attack once, without a bias', () => {
    const times = analysis.onsets.map(({ time }) => time);
    const errors = clip.attacks.map((attack) => nearest(times, attack) - attack);
    assert.equal(times.length, clip.attacks.length);
    assert.ok(errors.every((error) => Math.abs(error) < 0.01), `errors ${errors.map((error) => error.toFixed(3))}`);
    assert.ok(Math.abs(median(errors)) < 0.004, `bias ${median(errors)}`);
  });

  test('tells thuds from ticks', () => {
    const [thud, tick] = analysis.onsets;
    assert.ok(thud.low > 0.6 && tick.high > 0.6 && thud.pitch < tick.pitch && thud.strength > tick.strength);
  });

  test('gives the same result again, leaves its input alone and reports rising progress', () => {
    const before = clip.samples.slice();
    const progress: number[] = [];
    assert.deepEqual(analyzeAudio(clip.samples, clip.rate, (fraction) => progress.push(fraction)), analysis);
    assert.deepEqual(clip.samples, before);
    assert.ok(progress[0] === 0 && progress[progress.length - 1] === 1);
    assert.ok(progress.every((fraction, i) => i === 0 || fraction >= progress[i - 1]));
  });

  test('survives being cut to 1.5 s', () => {
    assertContract(analyzeAudio(clip.samples.slice(0, 1.5 * clip.rate), clip.rate), 1.5);
  });

  test('survives hard clipping', () => {
    const clipped = clip.samples.map((sample) => Math.max(-1, Math.min(1, 40 * sample)));
    const result = analyzeAudio(clipped, clip.rate);
    assertContract(result, 4);
    assert.ok(Math.abs(result.bpm - BPM) < 1, `${result.bpm} bpm`);
  });
});

describe('any input', () => {
  for (const rate of [8000, 96000]) {
    test(`${rate} Hz gives the same onset times`, () => {
      const clip = drumLoop(2, rate);
      const analysis = analyzeAudio(clip.samples, rate);
      assertContract(analysis, 2);
      const times = analysis.onsets.map(({ time }) => time);
      const errors = clip.attacks.map((attack) => nearest(times, attack) - attack);
      assert.ok(errors.every((error) => Math.abs(error) < 0.015), `errors ${errors.map((error) => error.toFixed(3))}`);
    });
  }

  test('silence has no onsets and no confidence', () => {
    const analysis = analyzeAudio(new Float32Array(11025), 44100);
    assertContract(analysis, 0.25);
    assert.equal(analysis.onsets.length, 0);
    assert.equal(analysis.confidence, 0);
  });

  test('noise is not mistaken for a rhythm', () => {
    let state = 1;
    const noise = Float32Array.from({ length: 1.6 * 44100 }, () => {
      state = (state * 48271) % 2147483647;
      return state / 2147483647 - 0.5;
    });
    const analysis = analyzeAudio(noise, 44100);
    assertContract(analysis, 1.6);
    assert.ok(analysis.confidence < 0.3, `confidence ${analysis.confidence}`);
  });

  test('an empty buffer does not throw', () => assert.deepEqual(analyzeAudio(new Float32Array(0), 44100).onsets, []));
});
