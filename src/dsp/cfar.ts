/**
 * CFAR (Constant False Alarm Rate) threshold estimation using decoy candidates.
 *
 * Computes a detection threshold for bearing fault scores by evaluating
 * searchScore at a grid of frequencies that are known to be free of shaft
 * harmonics and bearing fault harmonics. The 99th percentile of those
 * "decoy" scores sets the threshold, ensuring a low false-alarm rate.
 */

import { Spectrum } from '../types';
import { searchScore } from './prominence';

/**
 * Linear-interpolation 99th percentile of an array of scores.
 * Returns 0 if the array is empty.
 */
function percentile99(scores: number[]): number {
  if (scores.length === 0) return 0;
  const sorted = [...scores].sort((a, b) => a - b);
  const idx = 0.99 * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

/**
 * Compute the CFAR detection threshold for bearing fault candidates.
 *
 * @param env   Envelope spectrum (f, S, df)
 * @param fr    Shaft frequency in Hz
 * @param bpfo  Ball-pass frequency outer race in Hz
 * @param bpfi  Ball-pass frequency inner race in Hz
 * @returns     Threshold in dB — max(6, 99th percentile of decoy scores)
 */
export function cfarThreshold(
  env: Spectrum,
  fr: number,
  bpfo: number,
  bpfi: number
): number {
  // Build the set of known frequencies to avoid (k·fr, k·bpfo, k·bpfi for k = 1..10)
  const known: number[] = [];
  for (let k = 1; k <= 10; k++) {
    known.push(k * fr);
    known.push(k * bpfo);
    known.push(k * bpfi);
  }

  // Generate 480 evenly spaced candidate frequencies
  const fMin = 0.5 * Math.min(bpfo, bpfi);
  const fMax = 1.6 * Math.max(bpfo, bpfi);
  const nGrid = 480;
  const grid: number[] = [];
  for (let i = 0; i < nGrid; i++) {
    grid.push(fMin + (i / (nGrid - 1)) * (fMax - fMin));
  }

  // Keep only candidates that are well clear of every known frequency
  const kept = grid.filter((g) => {
    for (const kf of known) {
      if (Math.abs(g - kf) <= 0.06 * kf) return false;
      if (Math.abs(2 * g - kf) <= 0.06 * kf) return false;
    }
    return true;
  });

  if (kept.length === 0) return 6;

  // Evaluate searchScore at each kept candidate
  const scores = kept.map((g) => searchScore(env.f, env.S, g).score);

  return Math.max(6, percentile99(scores));
}
