/** Mono PCM reduced to the rate the analysis works at. */
export interface Signal {
  samples: Float32Array;
  rate: number;
}

const TARGET_RATE = 22050;
const DC_CUTOFF_HZ = 20;
const FILTER_HALF_ZEROS = 8;
/** Loud passages are scaled to this RMS so every later threshold is level independent. */
const REFERENCE_RMS = 0.1;
const LEVEL_BLOCK_SEC = 0.1;
const LOUD_QUANTILE = 0.9;
/** Below this RMS (-80 dBFS) a file is treated as silent instead of amplified. */
const SILENCE_RMS = 1e-4;

/** Windowed-sinc low-pass; symmetric, so decimation adds no delay. */
function decimationFilter(factor: number): Float32Array {
  const half = FILTER_HALF_ZEROS * factor;
  const taps = new Float32Array(2 * half + 1);
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    const x = (0.92 * i) / factor;
    const sinc = i === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const window = 0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1));
    taps[i + half] = sinc * window;
    sum += taps[i + half];
  }
  return taps.map((tap) => tap / sum);
}

function decimate(input: Float32Array, factor: number): Float32Array {
  if (factor === 1) return Float32Array.from(input);
  const taps = decimationFilter(factor);
  const half = (taps.length - 1) >> 1;
  const output = new Float32Array(Math.floor((input.length - 1) / factor) + 1);
  for (let i = 0; i < output.length; i++) {
    const start = i * factor - half;
    const from = Math.max(0, -start);
    const to = Math.min(taps.length, input.length - start);
    let sum = 0;
    for (let t = from; t < to; t++) sum += taps[t] * input[start + t];
    output[i] = sum;
  }
  return output;
}

/** One-pole high-pass, in place. Also replaces NaN and infinities by silence. */
function removeDc(samples: Float32Array, rate: number): void {
  const keep = Math.exp((-2 * Math.PI * DC_CUTOFF_HZ) / rate);
  let previousIn = Number.isFinite(samples[0]) ? samples[0] : 0;
  let previousOut = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = Number.isFinite(samples[i]) ? samples[i] : 0;
    previousOut = keep * (previousOut + x - previousIn);
    previousIn = x;
    samples[i] = previousOut;
  }
}

function loudRms(signal: Signal): number {
  const block = Math.max(1, Math.round(signal.rate * LEVEL_BLOCK_SEC));
  const levels: number[] = [];
  for (let start = 0; start < signal.samples.length; start += block) {
    const end = Math.min(signal.samples.length, start + block);
    let sum = 0;
    for (let i = start; i < end; i++) sum += signal.samples[i] ** 2;
    levels.push(Math.sqrt(sum / (end - start)));
  }
  levels.sort((a, b) => a - b);
  return levels[Math.floor(LOUD_QUANTILE * (levels.length - 1))] ?? 0;
}

/** Decimated, DC free, level normalised copy; null when the input is silent. */
export function prepareSignal(input: Float32Array, sampleRate: number): Signal | null {
  if (input.length === 0) return null;
  const factor = Math.max(1, Math.round(sampleRate / TARGET_RATE));
  const signal = { samples: decimate(input, factor), rate: sampleRate / factor };
  removeDc(signal.samples, signal.rate);
  const rms = loudRms(signal);
  if (!(rms > SILENCE_RMS)) return null;
  const gain = REFERENCE_RMS / rms;
  for (let i = 0; i < signal.samples.length; i++) signal.samples[i] *= gain;
  return signal;
}

/** Copies samples around `center` into `frame`, times `window`, zero padded at the edges. */
export function windowedFrame(signal: Signal, center: number, window: Float32Array, frame: Float32Array): void {
  const { samples } = signal;
  const start = Math.round(center) - (window.length >> 1);
  for (let i = 0; i < window.length; i++) {
    const at = start + i;
    frame[i] = at >= 0 && at < samples.length ? samples[at] * window[i] : 0;
  }
}
