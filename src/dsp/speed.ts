/**
 * src/dsp/speed.ts
 * Shaft speed estimation from a Welch amplitude spectrum.
 * Pure function — no DOM, no network, no side effects.
 *
 * Algorithm (from tech.md step 7):
 *  1. Build an internal mains-hum-masked copy of the spectrum.
 *  2. Coarse grid search over [0.88, 1.13] * nominalHz.
 *  3. Parabolic refinement on each harmonic k = 1..5.
 *  4. Prominence-weighted mean of qualified harmonic estimates.
 */

import type { Spectrum, LineHz } from '../types';
import { prom } from './prominence';

/**
 * Prominence at f0, but only if the strongest non-missing bin in the peak
 * window is a true local maximum (both neighbours present and not larger).
 * Otherwise the window is just catching the slope of a peak outside it → −99.
 */
function localMaxProm(f: Float64Array, S: Float64Array, f0: number, df: number): number {
  const h = Math.max(0.01 * f0, 1.5 * df);
  const N = f.length;
  const lo = Math.max(0, Math.ceil((f0 - h - f[0]) / df));
  const hi = Math.min(N - 1, Math.floor((f0 + h - f[0]) / df));
  let j = -1;
  let v = -Infinity;
  for (let i = lo; i <= hi; i++) {
    const s = S[i];
    if (!isNaN(s) && s > v) {
      v = s;
      j = i;
    }
  }
  if (j <= 0 || j >= N - 1) return -99;
  const a = S[j - 1];
  const c = S[j + 1];
  if (isNaN(a) || isNaN(c) || v < a || v < c) return -99;
  return prom(f, S, f0);
}

/**
 * Estimate the shaft rotation frequency from a Welch amplitude spectrum.
 *
 * @param raw       Welch spectrum (f, S, df) — NOT modified.
 * @param nominalHz Nameplate shaft frequency in Hz (rpm / 60).
 * @param lineHz    Mains frequency (50 or 60 Hz) for hum masking.
 * @returns         { speedHz, confidence }
 */
export function estimateSpeed(
  raw: Spectrum,
  nominalHz: number,
  lineHz: LineHz,
): { speedHz: number; confidence: 'high' | 'low' } {
  const { f, S, df } = raw;
  const N = f.length;

  // -------------------------------------------------------------------------
  // Step 1 — Mains-hum masking
  // -------------------------------------------------------------------------
  // Build a masked copy. Bins within ±1.5·df of m·2·lineHz (m = 1, 2, …,
  // while m·2·lineHz ≤ 2000) are set to NaN.
  const masked = new Float64Array(S);

  const halfBin = 1.5 * df;
  for (let m = 1; m * 2 * lineHz <= 2000; m++) {
    const humFreq = m * 2 * lineHz;
    for (let k = 0; k < N; k++) {
      if (Math.abs(f[k] - humFreq) <= halfBin) {
        masked[k] = NaN;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Step 2 — Coarse search
  // -------------------------------------------------------------------------
  const gLo = 0.88 * nominalHz;
  const gHi = 1.13 * nominalHz;
  const gStep = df / 4;

  let bestG = nominalHz;
  let bestScore = -Infinity;

  for (let g = gLo; g <= gHi + gStep * 0.5; g += gStep) {
    let score = 0;
    for (let k = 1; k <= 5; k++) {
      score += Math.max(localMaxProm(f, masked, k * g, df) - 6, 0);
    }
    if (score > bestScore) {
      bestScore = score;
      bestG = g;
    }
  }

  if (bestScore < 10) {
    return { speedHz: nominalHz, confidence: 'low' };
  }

  // -------------------------------------------------------------------------
  // Step 3 — Parabolic refinement
  // -------------------------------------------------------------------------
  const qualified: Array<{ est: number; weight: number }> = [];

  for (let k = 1; k <= 5; k++) {
    const target = k * bestG;
    const winHalf = Math.max(0.01 * target, 1.5 * df);
    const winLo = target - winHalf;
    const winHi = target + winHalf;

    // Find index of the max non-NaN bin within the window
    let j = -1;
    let jVal = -Infinity;
    for (let i = 0; i < N; i++) {
      if (f[i] < winLo || f[i] > winHi) continue;
      const v = masked[i];
      if (isNaN(v)) continue;
      if (v > jVal) {
        jVal = v;
        j = i;
      }
    }

    // Skip if no bin found or at array boundary (needs neighbours)
    if (j < 0 || j === 0 || j === N - 1) continue;

    const vPrev = masked[j - 1];
    const vNext = masked[j + 1];

    // Skip if either neighbour is NaN
    if (isNaN(vPrev) || isNaN(vNext)) continue;

    // Skip if not a local maximum (S[j] >= both neighbours, as in tech.md)
    if (!(masked[j] >= vPrev && masked[j] >= vNext)) continue;

    // Compute prominence; skip if < 10 dB
    const p = prom(f, masked, f[j]);
    if (p < 10) continue;

    // Parabolic interpolation in log-amplitude space
    const a = Math.log(vPrev);
    const b = Math.log(masked[j]);
    const c = Math.log(vNext);

    const den = a - 2 * b + c;

    // Skip if parabola is not concave (den must be < 0)
    if (!(den < 0)) continue;

    const delta = Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den));
    const est = (f[j] + delta * df) / k;

    qualified.push({ est, weight: p });
  }

  // -------------------------------------------------------------------------
  // Step 4 — Result
  // -------------------------------------------------------------------------
  if (qualified.length > 0) {
    // Consistency: anchor on the most prominent harmonic, drop estimates
    // more than 0.4 % away from it.
    let anchor = qualified[0];
    for (const q of qualified) if (q.weight > anchor.weight) anchor = q;
    const consistent = qualified.filter(
      (q) => Math.abs(q.est - anchor.est) <= 0.004 * anchor.est,
    );

    let sumW = 0;
    let sumWE = 0;
    for (const { est, weight } of consistent) {
      sumW += weight;
      sumWE += weight * est;
    }
    return { speedHz: sumWE / sumW, confidence: 'high' };
  }

  return { speedHz: bestG, confidence: 'low' };
}
