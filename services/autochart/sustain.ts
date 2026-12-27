import { clamp } from './numeric.ts';
import type { Rise } from './rise.ts';
import { expand } from './spectrogram.ts';
import type { BandSpectrogram } from './spectrogram.ts';

const MAX_SUSTAIN_SEC = 6;
/** Drums have mostly died away this long after the attack. */
const BODY_SEC = 0.1;
/** Below this share of energy left after the transient, a sound is purely percussive. */
const PERCUSSIVE_BODY = 0.25;
const BODY_BAND_SHARE = 0.1;
/** Ring time is read where this share of the body's weight has already faded. */
const RINGING_QUANTILE = 0.75;
/** A band has faded once less than this share of its rise is left (about -10 dB). */
const FADED_SHARE = 0.32;
const REATTACK_SHARE = 0.6;
const DIP_SHARE = 0.7;
const FRAME_STRIDE = 2;

/**
 * Seconds until the body of the sound has faded or was struck again. The body is
 * what is left once the percussive transient is over, so a held note counts even
 * when a much louder drum starts together with it.
 */
export function ringTime(spec: BandSpectrogram, time: number, rise: Rise): number {
  const { bands, data, frames, hopSec } = spec;
  const bodyFrame = Math.min(frames - 1, Math.round((time + BODY_SEC) / hopSec));
  const body = rise.amount.map((amount, b) => clamp(expand(data[bodyFrame * bands + b]) - rise.before[b], 0, amount));
  const total = body.reduce((a, b) => a + b, 0);
  if (total <= PERCUSSIVE_BODY * rise.total) return BODY_SEC;

  const audible = BODY_BAND_SHARE * body.reduce((a, b) => Math.max(a, b), 0);
  const rings = Array.from(body, (level, b) => ({ level, b }))
    .filter(({ level }) => level >= audible)
    .map(({ level, b }) => ({ end: fadeFrame(spec, b, bodyFrame, rise.before[b], level) * hopSec, weight: Math.sqrt(level) }))
    .sort((a, b) => a.end - b.end);
  let missing = RINGING_QUANTILE * rings.reduce((sum, { weight }) => sum + weight, 0);
  let i = 0;
  while (i < rings.length - 1 && missing > rings[i].weight) missing -= rings[i++].weight;
  return Math.max(0, rings[i].end - time);
}

/** First frame at which a band has lost the `amount` it had above `before`. */
function fadeFrame(spec: BandSpectrogram, band: number, start: number, before: number, amount: number): number {
  const { bands, data, frames, hopSec } = spec;
  const lowest = Math.max(0, band - 1);
  const highest = Math.min(bands - 1, band + 1);
  // Vibrato moves a held note between neighbouring bands, so those count as well.
  const level = (f: number): number =>
    expand(Math.max(data[f * bands + lowest], data[f * bands + band], data[f * bands + highest])) - before;
  const last = Math.min(frames - 1, start + Math.round(MAX_SUSTAIN_SEC / hopSec));
  let quietest = Infinity;
  for (let f = start; f <= last; f += FRAME_STRIDE) {
    const now = level(f);
    if (now < FADED_SHARE * amount) return f;
    // A drum on top of a steady note also jumps up; only a dip before the jump means a new strike.
    if (quietest < DIP_SHARE * amount && now > quietest + REATTACK_SHARE * amount) return f;
    quietest = Math.min(quietest, now);
  }
  return last;
}
