export const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x));

export function quantile(values: ArrayLike<number>, q: number): number {
  if (values.length === 0) return 0;
  const sorted = Float64Array.from(values).sort();
  const at = q * (sorted.length - 1);
  const below = Math.floor(at);
  const above = Math.min(sorted.length - 1, below + 1);
  return sorted[below] + (at - below) * (sorted[above] - sorted[below]);
}

export const median = (values: ArrayLike<number>): number => quantile(values, 0.5);

export function mean(values: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return values.length ? sum / values.length : 0;
}

/** Centred moving average; the window shrinks at the edges. */
export function movingAverage(values: Float32Array, radius: number): Float32Array {
  const prefix = new Float64Array(values.length + 1);
  for (let i = 0; i < values.length; i++) prefix[i + 1] = prefix[i] + values[i];
  return values.map((_, i) => {
    const from = Math.max(0, i - radius);
    const to = Math.min(values.length, i + radius + 1);
    return (prefix[to] - prefix[from]) / (to - from);
  });
}

/** Sub-sample offset (-0.5..0.5) of a peak from its two neighbours. */
export function parabolicOffset(left: number, peak: number, right: number): number {
  const curvature = left - 2 * peak + right;
  return curvature < 0 ? clamp((0.5 * (left - right)) / curvature, -0.5, 0.5) : 0;
}

/** Rank of each value scaled to 0..1; ties share their mean rank. */
export function rankScale(values: ArrayLike<number>): number[] {
  const order = Array.from({ length: values.length }, (_, i) => i).sort((a, b) => values[a] - values[b]);
  const ranks = new Array<number>(values.length).fill(0.5);
  for (let i = 0; i < order.length && order.length > 1; ) {
    let j = i;
    while (j + 1 < order.length && values[order[j + 1]] === values[order[i]]) j++;
    for (let k = i; k <= j; k++) ranks[order[k]] = (i + j) / 2 / (order.length - 1);
    i = j + 1;
  }
  return ranks;
}

/** Weighted least squares for y = offset + slope * x. */
export class LineFit {
  weight = 0;
  private x = 0;
  private y = 0;
  private xx = 0;
  private xy = 0;

  add(x: number, y: number, weight: number): void {
    this.weight += weight;
    this.x += weight * x;
    this.y += weight * y;
    this.xx += weight * x * x;
    this.xy += weight * x * y;
  }

  /** `ridge` pulls the slope towards 0, which matters only when there are few points. */
  solve(ridge = 0): { offset: number; slope: number } | null {
    const spread = this.weight * (this.xx + ridge) - this.x * this.x;
    if (spread <= 1e-9 * this.weight * this.weight) return null;
    const slope = (this.weight * this.xy - this.x * this.y) / spread;
    return { offset: (this.y - slope * this.x) / this.weight, slope };
  }
}
