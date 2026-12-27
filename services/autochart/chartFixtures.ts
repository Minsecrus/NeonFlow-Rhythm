// Made-up analyses for the chart tests.

import type { AudioAnalysis, Onset } from './contract.ts';

const HOP = 0.05;

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stretch of repeated bars. Each part has one character per sixteenth. */
export interface Section {
  bars: number;
  energy: number;
  /** "x" strikes. */
  kick?: string;
  snare?: string;
  hat?: string;
  /** 0-9 = pitch from low to high, "-" lets the note before it ring on. */
  melody?: string;
}

const KICK = { strength: 0.9, low: 0.8, mid: 0.15, high: 0.05, pitch: 0.1, sustain: 0.1 };
const SNARE = { strength: 0.8, low: 0.1, mid: 0.35, high: 0.55, pitch: 0.6, sustain: 0.1 };
const HAT = { strength: 0.2, low: 0, mid: 0.1, high: 0.9, pitch: 0.9, sustain: 0.03 };
const TONE = { strength: 0.7, low: 0.15, mid: 0.7, high: 0.15 };

export function loopSong(bpm: number, sections: Section[]): AudioAnalysis {
  const step = 15 / bpm;
  const onsets: Onset[] = [];
  const values: number[] = [];
  let bars = 0;
  for (const { bars: length, energy, kick = '', snare = '', hat = '', melody = '' } of sections) {
    for (let i = 0; i < 16 * length; i++) {
      const time = (16 * bars + i) * step;
      const tone = melody[i % 16] ?? '-';
      const ringing = /^-*/.exec(melody.slice((i % 16) + 1))![0].length + 1;
      // The loudest part that strikes hides the others, as in a real detector.
      const sound = kick[i % 16] === 'x' ? KICK
        : snare[i % 16] === 'x' ? SNARE
          : tone >= '0' ? { ...TONE, pitch: 0.2 + Number(tone) * 0.06, sustain: ringing * step }
            : hat[i % 16] === 'x' ? HAT : null;
      if (sound) onsets.push({ time, ...sound, strength: sound.strength * (0.6 + 0.4 * energy) });
    }
    bars += length;
    while (values.length * HOP < 16 * bars * step) values.push(energy);
  }
  const duration = 16 * bars * step;
  const beats = Array.from({ length: 4 * bars }, (_, i) => i * 4 * step);
  return { duration, bpm, confidence: 1, beats, downbeat: 0, onsets, energy: { hop: HOP, values } };
}

/** Verse, chorus, break, chorus. */
export const popSong = (bpm = 120): AudioAnalysis => {
  const verse = { bars: 8, energy: 0.5, kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' };
  const chorus = { bars: 8, energy: 1, kick: 'x...x...x...x...', hat: 'xxxxxxxxxxxxxxxx', melody: '9-7-6-7-9-7-6-4-' };
  return loopSong(bpm, [verse, chorus, { bars: 4, energy: 0.2, melody: '4-------7-------' }, chorus]);
};

/** Nothing musical about it: any tempo, any density, partly off the beat, partly silent. */
export function randomAnalysis(random: () => number): AudioAnalysis {
  const duration = 3 + random() ** 2 * 140;
  const bpm = 50 + random() * 190;
  const wobble = random() < 0.3 ? 0.15 : 0.01;
  const beats: number[] = [];
  for (let time = random(); time < duration; time += (60 / bpm) * (1 + (random() - 0.5) * wobble)) beats.push(time);

  const rate = 0.3 + random() ** 2 * 25;
  const onBeat = random();
  const onsets: Onset[] = [];
  for (let time = random(); time < duration; time += 0.02 - Math.log(1 - random()) / rate) {
    const isSnapped = random() < onBeat;
    const [low, mid, high] = [random(), random(), random()];
    const total = low + mid + high;
    onsets.push({
      time: isSnapped ? Math.round(time / (15 / bpm)) * (15 / bpm) : time,
      strength: random(),
      low: low / total,
      mid: mid / total,
      high: high / total,
      pitch: random(),
      sustain: random() ** 3 * 4,
    });
  }
  onsets.sort((a, b) => a.time - b.time);
  const silence = random() * 0.4;
  const values = Array.from({ length: Math.ceil(duration / HOP) }, (_, i) =>
    (Math.sin(i / 90) > silence - 1 ? 0.3 + 0.7 * Math.abs(Math.sin(i / 200)) : 0));
  return {
    duration,
    bpm,
    confidence: random(),
    beats,
    downbeat: Math.floor(random() * 4),
    onsets: onsets.filter(({ time }, i) => time <= duration && (i === 0 || time > onsets[i - 1].time)),
    energy: { hop: HOP, values },
  };
}
