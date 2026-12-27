import { analyzeAudio } from './analyze.ts';
import type { AudioAnalysis } from './contract.ts';

export interface AnalysisRequest {
  samples: Float32Array;
  sampleRate: number;
}

export type AnalysisMessage =
  | { type: 'progress'; fraction: number }
  | { type: 'done'; analysis: AudioAnalysis }
  | { type: 'error'; message: string };

const post = (message: AnalysisMessage) => self.postMessage(message);

self.onmessage = (event: MessageEvent<AnalysisRequest>) => {
  const { samples, sampleRate } = event.data;
  try {
    const analysis = analyzeAudio(samples, sampleRate, fraction => post({ type: 'progress', fraction }));
    post({ type: 'done', analysis });
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
