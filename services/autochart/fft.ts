/** Writes the power spectrum (size / 2 + 1 bins) of a real frame into `power`. */
export type PowerSpectrum = (frame: Float32Array, power: Float32Array) => void;

export function hannWindow(size: number): Float32Array {
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size);
  return window;
}

function bitReversal(size: number): Uint32Array {
  const table = new Uint32Array(size);
  const bits = Math.log2(size);
  for (let i = 0; i < size; i++) {
    let reversed = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) reversed |= 1 << (bits - 1 - b);
    table[i] = reversed;
  }
  return table;
}

/**
 * Real FFT of a power-of-two size. The frame is packed into a complex FFT of
 * half the size, which is about twice as fast as a plain complex transform.
 */
export function createPowerSpectrum(size: number): PowerSpectrum {
  const half = size >> 1;
  const reversed = bitReversal(half);
  const re = new Float64Array(half);
  const im = new Float64Array(half);
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  for (let i = 0; i < half; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / size);
    sin[i] = -Math.sin((2 * Math.PI * i) / size);
  }

  const transform = (): void => {
    for (let span = 1; span < half; span <<= 1) {
      const stride = half / span;
      for (let k = 0; k < span; k++) {
        const wr = cos[k * stride];
        const wi = sin[k * stride];
        for (let a = k; a < half; a += span << 1) {
          const b = a + span;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  };

  return (frame, power) => {
    for (let i = 0; i < half; i++) {
      const j = reversed[i];
      re[i] = frame[2 * j];
      im[i] = frame[2 * j + 1];
    }
    transform();
    power[0] = (re[0] + im[0]) ** 2;
    power[half] = (re[0] - im[0]) ** 2;
    for (let k = 1; k < half; k++) {
      const m = half - k;
      const evenRe = 0.5 * (re[k] + re[m]);
      const evenIm = 0.5 * (im[k] - im[m]);
      const oddRe = 0.5 * (im[k] + im[m]);
      const oddIm = 0.5 * (re[m] - re[k]);
      const xr = evenRe + oddRe * cos[k] - oddIm * sin[k];
      const xi = evenIm + oddRe * sin[k] + oddIm * cos[k];
      power[k] = xr * xr + xi * xi;
    }
  };
}
