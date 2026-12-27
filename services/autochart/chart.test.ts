import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AudioAnalysis, Onset } from './contract.ts';
import { loopSong, popSong, randomAnalysis, seededRandom } from './chartFixtures.ts';
import { generateChart } from './chartGenerator.ts';
import { CHART_LIMITS, DIFFICULTIES } from './chartLimits.ts';
import type { ChartDifficulty, ChartNote, KeyMode, Lane } from './chartLimits.ts';
import { validateChart } from './playability.ts';

const GOOD_WINDOW = 0.12;
const KEY_MODES: KeyMode[] = [4, 6];

const between = <T extends { time: number }>(items: T[], from: number, to: number) =>
  items.filter((item) => item.time >= from && item.time < to);

const onsetAt = (analysis: AudioAnalysis, time: number): Onset =>
  analysis.onsets.reduce((best, onset) => (Math.abs(onset.time - time) < Math.abs(best.time - time) ? onset : best));

/** Generates every chart and checks what must hold for any input. Returns those for 4 keys. */
function checkedCharts(analysis: AudioAnalysis, label: string, seed = 1): Record<ChartDifficulty, ChartNote[]> {
  const [fourKeys] = KEY_MODES.map((keys) => checkedDifficulties(analysis, `${label} ${keys}K`, seed, keys));
  return fourKeys;
}

function checkedDifficulties(
  analysis: AudioAnalysis, label: string, seed: number, keys: KeyMode,
): Record<ChartDifficulty, ChartNote[]> {
  let easier = 0;
  const charts = DIFFICULTIES.map((difficulty) => {
    const notes = generateChart(analysis, { difficulty, seed, keys });
    assert.deepEqual(validateChart(notes, analysis, difficulty, keys).violations, [], `${label} ${difficulty}`);
    assert.ok(notes.length >= easier, `${label}: ${difficulty} has ${notes.length} notes, the easier one ${easier}`);
    easier = notes.length;
    return [difficulty, notes];
  });
  return Object.fromEntries(charts);
}

describe('any input gives a playable chart that grows with difficulty', () => {
  test('the limits leave a free lane for every row', () => {
    for (const keys of KEY_MODES) {
      for (const { rowGap, handGap, laneGap, releaseGap, handSize } of Object.values(CHART_LIMITS[keys])) {
        assert.ok(2 * rowGap >= handGap && 2 * handGap >= laneGap && handSize < keys / 2);
        // Closer than this, one key press could be judged against either note.
        assert.ok(laneGap > GOOD_WINDOW && releaseGap > GOOD_WINDOW);
      }
    }
  });

  test('400 random analyses', () => {
    const random = seededRandom(2024);
    let nonEmpty = 0;
    for (let i = 0; i < 400; i++) {
      const { Expert } = checkedCharts(randomAnalysis(random), `case ${i}`, i);
      if (Expert.length > 0) nonEmpty++;
    }
    assert.ok(nonEmpty > 380, `only ${nonEmpty} charts have notes`);
  });

  test('songs from 60 to 240 bpm keep clear steps between the difficulties', () => {
    for (let bpm = 60; bpm <= 240; bpm += 12) {
      const song = popSong(bpm);
      const charts = checkedCharts(song, `${bpm} bpm`);
      const [easy, normal, hard, expert] = DIFFICULTIES.map((difficulty) => charts[difficulty].length / song.duration);
      assert.ok(easy > 0.6 && normal > 1.3 * easy && hard > 1.2 * normal && expert > hard, `${bpm}: ${[easy, normal, hard, expert]}`);
    }
  });

  test('perfectly even streams of every speed and sustain', () => {
    // Every gap and every tail falls exactly on a limit or on another note here.
    for (const step of [0.05, 0.081, 0.111, 0.125, 0.15, 0.181, 0.25, 0.301]) {
      for (const sustain of [0.05, 0.6, 3]) {
        const song = loopSong(15 / step, [{ bars: Math.ceil(5 / step), energy: 1, hat: 'x'.repeat(16) }]);
        song.onsets.forEach((onset, i) => Object.assign(onset, { sustain, pitch: ((i * 31) % 17) / 17 }));
        checkedCharts(song, `step ${step} sustain ${sustain}`);
      }
    }
  });
});

describe('degenerate input', () => {
  const song = popSong();
  const empty: Record<string, Partial<AudioAnalysis>> = {
    'no onsets': { onsets: [] },
    'zero duration': { duration: 0, beats: [], onsets: [], energy: { hop: 0.05, values: [] } },
    'half a second': { duration: 0.5, beats: [0], onsets: song.onsets.slice(0, 4) },
  };
  const playable: Record<string, Partial<AudioAnalysis>> = {
    'no beats': { beats: [] },
    'one beat': { beats: [3.2] },
    'no confidence': { confidence: 0 },
    'no loudness': { energy: { hop: 0.05, values: song.energy.values.map(() => 0) } },
    'a single onset': { onsets: [{ ...song.onsets[0], time: 10.4 }] },
    'three seconds': { duration: 3, beats: song.beats.slice(0, 6), onsets: between(song.onsets, 0, 3) },
  };
  for (const [name, change] of Object.entries(empty)) {
    test(`${name} gives an empty chart`, () => {
      assert.equal(checkedCharts({ ...song, ...change }, name).Expert.length, 0);
    });
  }
  for (const [name, change] of Object.entries(playable)) {
    test(`${name} still gives notes`, () => {
      assert.ok(checkedCharts({ ...song, ...change }, name).Easy.length > 0);
    });
  }

  test('12 minutes with 3000 onsets a minute take less than 2 seconds', () => {
    const random = seededRandom(3);
    const duration = 720;
    const onsets: Onset[] = [];
    for (let time = 0; time < duration; time += 0.01 + random() * 0.02) {
      onsets.push({ time, strength: random(), low: random(), mid: random(), high: random(), pitch: random(), sustain: random() });
    }
    const beats = Array.from({ length: 1500 }, (_, i) => i * 0.48);
    const energy = { hop: 0.05, values: Array.from({ length: 14400 }, (_, i) => 0.6 + 0.4 * Math.sin(i / 400)) };
    const analysis = { duration, bpm: 125, confidence: 0.7, beats, downbeat: 0, onsets, energy };
    for (const keys of KEY_MODES) {
      const start = performance.now();
      const notes = generateChart(analysis, { difficulty: 'Expert', keys });
      assert.ok(performance.now() - start < 2000);
      assert.deepEqual(validateChart(notes, analysis, 'Expert', keys).violations, []);
    }
  });
});

test('is deterministic, leaves its input alone and listens to the seed', () => {
  const song = popSong(128);
  const before = structuredClone(song);
  const first = generateChart(song, { difficulty: 'Hard', seed: 7 });
  assert.deepEqual(song, before);
  assert.deepEqual(generateChart(structuredClone(song), { difficulty: 'Hard', seed: 7 }), first);
  const lanes = Array.from({ length: 12 }, (_, seed) =>
    generateChart(song, { difficulty: 'Hard', seed }).map((note) => note.column).join(''));
  assert.ok(new Set(lanes).size >= 6, `${new Set(lanes).size} different charts from 12 seeds`);
});

describe('the chart follows the music', () => {
  test('notes sit exactly on their onsets, also when the beat grid is off', () => {
    const song = popSong();
    const shifted = { ...song, beats: song.beats.map((beat) => beat + 0.03) };
    for (const analysis of [song, shifted]) {
      for (const { time } of generateChart(analysis, { difficulty: 'Expert' })) {
        assert.equal(onsetAt(analysis, time).time, time);
      }
    }
  });

  test('faint attacks are left out unless the rhythm repeats them', () => {
    const random = seededRandom(5);
    const beat = loopSong(120, [{ bars: 32, energy: 1, kick: 'x...x...x...x...' }]);
    const noise = Array.from({ length: 80 }, () => ({ ...beat.onsets[0], time: random() * beat.duration, strength: 0.15 }));
    const onsets = [...beat.onsets, ...noise].sort((a, b) => a.time - b.time);
    for (const confidence of [0.5, 1]) {
      const notes = generateChart({ ...beat, confidence, onsets }, { difficulty: 'Expert' });
      const faint = notes.filter((note) => onsetAt({ ...beat, onsets }, note.time).strength < 0.2).length;
      assert.ok(faint < 0.15 * notes.length, `${faint} of ${notes.length} notes are faint at confidence ${confidence}`);
    }
    const hats = loopSong(120, [{ bars: 32, energy: 1, kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.' }]);
    const played = generateChart(hats, { difficulty: 'Expert' }).filter((note) => onsetAt(hats, note.time).strength < 0.25);
    assert.ok(played.length > 100, `${played.length} of 128 quiet hats`);
  });

  test('Easy stays on the beat and choruses are busier than breaks', () => {
    const song = popSong();
    const easy = generateChart(song, { difficulty: 'Easy' });
    const onBeat = easy.filter(({ time }) => Math.abs(time * 2 - Math.round(time * 2)) < 0.01).length;
    assert.ok(onBeat > 0.9 * easy.length, `${onBeat} of ${easy.length} on the beat`);
    for (const difficulty of DIFFICULTIES) {
      const notes = generateChart(song, { difficulty });
      const [verse, chorus] = [between(notes, 0, 16).length, between(notes, 16, 32).length];
      assert.ok(chorus > 1.2 * verse, `${difficulty} ${verse} ${chorus}`);
    }
  });

  test('chords are spread over the whole song', () => {
    const song = loopSong(128, [{ bars: 48, energy: 1, kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.' }]);
    for (const difficulty of ['Normal', 'Hard', 'Expert'] as const) {
      const notes = generateChart(song, { difficulty });
      for (let start = 0; start + 15 <= song.duration; start += 15) {
        const part = between(notes, start, start + 15);
        const rows = new Set(part.map((note) => note.time)).size;
        const share = (part.length - rows) / rows;
        assert.ok(share > 0 && share < 2 * CHART_LIMITS[4][difficulty].chordShare, `${difficulty} ${share} from ${start}s`);
      }
    }
  });

  test('ringing sounds become holds that end with the sound, drums do not', () => {
    const song = loopSong(120, [{ bars: 16, energy: 1, melody: '2-------7-----4-' }]);
    for (const difficulty of DIFFICULTIES) {
      const holds = generateChart(song, { difficulty }).filter((note) => note.duration > 0);
      assert.ok(holds.length >= 4, `${difficulty} has ${holds.length} holds`);
      for (const { time, duration } of holds) assert.ok(duration <= onsetAt(song, time).sustain);
    }
    const drums = loopSong(120, [{ bars: 16, energy: 1, kick: 'x...x...x...x...' }]);
    assert.ok(generateChart(drums, { difficulty: 'Expert' }).every((note) => note.duration === 0));
  });

  test('bars with the same rhythm get the same lanes', () => {
    const song = loopSong(120, [{ bars: 32, energy: 1, kick: 'x.......x.......', melody: '..4...7...9.6.4.' }]);
    // Not on Easy: three notes a bar would leave a lane empty without some change.
    for (const difficulty of ['Normal', 'Hard', 'Expert'] as const) {
      const notes = generateChart(song, { difficulty });
      const lanesOf = new Map<string, Lane[]>();
      let kept = 0;
      let total = 0;
      for (let start = 0; start < song.duration; start += 2) {
        const bar = between(notes, start, start + 2);
        const rhythm = bar.map((note) => (note.time - start).toFixed(2)).join();
        const lanes = bar.map((note) => note.column);
        const before = lanesOf.get(rhythm);
        if (before) {
          kept += lanes.filter((lane, i) => lane === before[i]).length;
          total += lanes.length;
        }
        lanesOf.set(rhythm, lanes);
      }
      assert.ok(total > 40 && kept > 0.7 * total, `${difficulty}: ${kept} of ${total}`);
    }
  });

  test('melodies move across the lanes in their own direction', () => {
    for (const keys of KEY_MODES) {
      let agree = 0;
      let moves = 0;
      for (const melody of ['0-3-6-9-8-6-3-1-', '9-7-5-3-1-3-5-7-', '4---6-7-9---7-6-']) {
        const song = loopSong(110, [{ bars: 32, energy: 1, melody }]);
        for (const difficulty of ['Normal', 'Hard', 'Expert'] as const) {
          const notes = generateChart(song, { difficulty, keys });
          const singles = notes.filter((note) => notes.filter((other) => other.time === note.time).length === 1);
          for (let i = 1; i < singles.length; i++) {
            const rise = onsetAt(song, singles[i].time).pitch - onsetAt(song, singles[i - 1].time).pitch;
            if (rise === 0) continue;
            moves++;
            if (Math.sign(singles[i].column - singles[i - 1].column) === Math.sign(rise)) agree++;
          }
        }
      }
      // Lanes picked at random agree in 3 of 8 cases with 4 keys, and in 5 of 12 with 6.
      assert.ok(agree > 0.65 * moves, `${keys} keys: ${agree} of ${moves}`);
    }
  });
});

describe('six keys', () => {
  const song = popSong(128);
  const rowsOf = (difficulty: ChartDifficulty, keys: KeyMode = 6) => {
    const notes = generateChart(song, { difficulty, keys });
    return [...new Set(notes.map((note) => note.time))].map((time) => notes.filter((note) => note.time === time));
  };
  const isOneHand = (row: ChartNote[]) => row.every(({ column }) => column < 3) || row.every(({ column }) => column > 2);

  test('keep the rhythm of the four key chart', () => {
    for (const difficulty of ['Easy', 'Normal', 'Hard'] as const) {
      const [four, six] = KEY_MODES.map((keys) => rowsOf(difficulty, keys).map(([{ time }]) => time));
      const shared = six.filter((time) => four.includes(time)).length;
      assert.ok(shared > 0.95 * Math.max(four.length, six.length), `${difficulty}: ${shared} of ${four.length} and ${six.length}`);
    }
  });

  test('Hard and Expert add chords in one hand and three note chords, the easier charts do not', () => {
    for (const difficulty of ['Easy', 'Normal'] as const) {
      assert.ok(rowsOf(difficulty).every((row) => row.length === 1 || (row.length === 2 && !isOneHand(row))));
    }
    for (const difficulty of ['Hard', 'Expert'] as const) {
      const rows = rowsOf(difficulty);
      const pairs = rows.filter((row) => row.length === 2);
      const inOneHand = pairs.filter(isOneHand).length;
      assert.ok(inOneHand > 0 && inOneHand < 0.6 * pairs.length, `${difficulty}: ${inOneHand} of ${pairs.length} pairs`);
      assert.ok(rows.some((row) => row.length === 3), difficulty);
    }
  });
});

describe('the referee', () => {
  const tap = (time: number, column: Lane, duration = 0): ChartNote => ({ id: `${time}-${column}`, time, column, duration });
  const stream = (count: number, gap: number, lanes: number) =>
    Array.from({ length: count }, (_, i) => tap(1 + i * gap, (i % lanes) as Lane));
  /** Onsets (almost) everywhere, so that only the rule under test can complain. */
  const anything: AudioAnalysis = {
    ...popSong(),
    duration: 60,
    onsets: Array.from({ length: 6000 }, (_, i) => ({ ...popSong().onsets[0], time: i / 100 }))
      .filter(({ time }) => time < 40 || time > 41),
    energy: { hop: 1, values: Array.from({ length: 60 }, (_, i) => (i < 50 ? 1 : 0)) },
  };
  const cases: [string, ChartDifficulty, ChartNote[], RegExp | null, KeyMode?][] = [
    ['a fair chart', 'Normal', [...stream(9, 0.5, 4), tap(6, 1), tap(6, 3)], null],
    ['an early note', 'Easy', [tap(0.7, 0)], /before the player is ready/],
    ['a tail past the end', 'Expert', [tap(59, 0, 0.95)], /past the end/],
    ['unsorted notes', 'Easy', [tap(5, 0), tap(4, 2)], /out of order/],
    ['a repeated id', 'Easy', [tap(5, 0), { ...tap(7, 2), id: '5-0' }], /duplicate/],
    ['a bad time', 'Easy', [tap(NaN, 0)], /bad time/],
    ['a chord on Easy', 'Easy', [tap(5, 0), tap(5, 3)], /chordShare/],
    ['three notes at once', 'Expert', [tap(5, 0), tap(5, 1), tap(5, 3)], /3 notes in one row/],
    ['close rows', 'Hard', [tap(5, 0), tap(5.05, 3)], /rows too close/],
    ['a jack', 'Expert', [tap(5, 0), tap(5.12, 0)], /jack/],
    ['a tap right after a hold', 'Expert', [tap(5, 0, 1), tap(6.05, 0)], /just released/],
    ['a fast hand', 'Expert', [tap(5, 0), tap(5.09, 1)], /hand too fast/],
    ['a busy holding hand', 'Expert', [tap(5, 0, 1), tap(5.5, 1)], /holding hand/],
    ['two holds', 'Expert', [tap(5, 0, 1), tap(5.5, 2, 1)], /two holds/],
    ['a stream under a hold', 'Expert', [tap(5, 0, 1), tap(5.3, 2), tap(5.42, 3)], /too fast for the free hand/],
    ['a short hold', 'Expert', [tap(5, 0, 0.1)], /hold too short/],
    ['a long hold', 'Expert', [tap(5, 0, 9)], /hold too long/],
    ['only holds', 'Expert', [tap(5, 0, 1), tap(8, 3, 1)], /holdShare/],
    ['a burst', 'Easy', stream(6, 0.35, 4), /peakNps/],
    ['an endless rush', 'Easy', stream(130, 0.45, 4), /meanNps/],
    ['a one sided chart', 'Easy', stream(60, 0.8, 2), /lane 2 has 0%/],
    ['a note without a sound', 'Easy', [tap(40.5, 0)], /without a sound/],
    ['a note in silence', 'Easy', [tap(55, 0)], /in silence/],
    ['a chord in one hand', 'Expert', [tap(5, 0), tap(5, 1)], /2 notes for one hand/],
    ['a lane outside', 'Easy', [tap(5, 4)], /has lane 4/],
    ['a fair six key chart', 'Expert', [...stream(20, 0.5, 6), tap(20, 0), tap(20, 2), tap(20, 5)], null, 6],
    ['three notes in one hand', 'Expert', [tap(5, 3), tap(5, 4), tap(5, 5)], /3 notes for one hand/, 6],
    ['too many big chords', 'Expert', [...stream(5, 0.5, 6), tap(5, 0), tap(5, 2), tap(5, 5)], /bigChordShare/, 6],
    ['the third lane of a fast hand', 'Expert', [tap(5, 0), tap(5.09, 2)], /hand too fast/, 6],
    ['the first lane of the other hand', 'Expert', [tap(5, 2), tap(5.09, 3)], null, 6],
  ];
  for (const [name, difficulty, notes, expected, keys] of cases) {
    test(`judges ${name}`, () => {
      const violations = validateChart(notes, anything, difficulty, keys).violations.join('\n');
      if (expected) assert.match(violations, expected);
      else assert.equal(violations, '');
    });
  }
});
