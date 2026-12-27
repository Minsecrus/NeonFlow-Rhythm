import type { AudioAnalysis } from './contract.ts';

export type TempoFactor = 0.5 | 1 | 2;

/**
 * Re-reads the same song at half or double tempo. Beat trackers cannot always tell
 * 87 from 174 BPM, so the player gets the last word.
 */
export const rescaleTempo = (analysis: AudioAnalysis, factor: TempoFactor): AudioAnalysis => {
  const { beats, downbeat } = analysis;

  if (factor === 1) return analysis;

  if (factor === 0.5) {
    const first = downbeat % 2; // Keep the bar line on a beat that survives
    return {
      ...analysis,
      bpm: analysis.bpm / 2,
      beats: beats.filter((_, i) => i % 2 === first),
      downbeat: (downbeat - first) / 2,
    };
  }

  return {
    ...analysis,
    bpm: analysis.bpm * 2,
    beats: beats.flatMap((beat, i) => (i + 1 < beats.length ? [beat, (beat + beats[i + 1]) / 2] : [beat])),
    downbeat: (downbeat * 2) % 4,
  };
};
