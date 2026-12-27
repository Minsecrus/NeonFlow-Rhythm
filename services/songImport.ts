import { audioService } from './audioService';
import type { AudioAnalysis } from './autochart/contract.ts';
import type { AnalysisMessage, AnalysisRequest } from './autochart/analysis.worker.ts';

export const MIN_SONG_SECONDS = 5;
export const MAX_SONG_SECONDS = 12 * 60;
const MAX_FILE_BYTES = 200 * 1024 * 1024;

/** An import problem whose message is written for the player. */
export class SongImportError extends Error {}

export const titleFromFileName = (name: string): string =>
  name.replace(/\.[^.]+$/, '').replace(/[_\s]+/g, ' ').trim() || 'Untitled Track';

const tooLong = () => new SongImportError(`The track is too long. The limit is ${MAX_SONG_SECONDS / 60} minutes.`);

/** Reads the length from the file header. NaN when the browser cannot tell. */
const probeDuration = (file: Blob): Promise<number> =>
  new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = () => {
      URL.revokeObjectURL(url);
      resolve(audio.duration);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = finish;
    audio.onerror = finish;
    audio.src = url;
  });

export const decodeSong = async (file: Blob): Promise<AudioBuffer> => {
  if (file.size > MAX_FILE_BYTES) throw new SongImportError('This file is larger than 200 MB.');
  // Hours of audio would need gigabytes once decoded. The header can be a rough guess, so leave a margin.
  const headerDuration = await probeDuration(file);
  if (Number.isFinite(headerDuration) && headerDuration > MAX_SONG_SECONDS * 1.5) throw tooLong();

  let buffer: AudioBuffer;
  try {
    buffer = await audioService.decode(await file.arrayBuffer());
  } catch {
    throw new SongImportError('This browser cannot decode that file. Try MP3, WAV, OGG, FLAC or M4A.');
  }

  if (buffer.duration < MIN_SONG_SECONDS) {
    throw new SongImportError(`The track is too short. It needs at least ${MIN_SONG_SECONDS} seconds.`);
  }
  if (buffer.duration > MAX_SONG_SECONDS) throw tooLong();
  return buffer;
};

const mixToMono = (buffer: AudioBuffer): Float32Array => {
  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < mono.length; i++) mono[i] += data[i] / buffer.numberOfChannels;
  }
  return mono;
};

/** Runs the analysis off the main thread. Aborting stops the worker at once. */
export const analyzeSong = (
  buffer: AudioBuffer,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<AudioAnalysis> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./autochart/analysis.worker.ts', import.meta.url), { type: 'module' });

    const finish = (settle: () => void) => {
      worker.terminate();
      signal.removeEventListener('abort', onAbort);
      settle();
    };
    const onAbort = () => finish(() => reject(signal.reason));
    signal.addEventListener('abort', onAbort);

    worker.onmessage = ({ data }: MessageEvent<AnalysisMessage>) => {
      if (data.type === 'progress') onProgress(data.fraction);
      else if (data.type === 'done') finish(() => resolve(data.analysis));
      else finish(() => reject(new Error(data.message)));
    };
    worker.onerror = event => finish(() => reject(new Error(event.message || 'The analysis worker failed to start.')));

    const samples = mixToMono(buffer);
    const request: AnalysisRequest = { samples, sampleRate: buffer.sampleRate };
    worker.postMessage(request, [samples.buffer]);
  });
