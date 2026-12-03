/**
 * src/dsp/envelope.ts
 * Envelope spectrum estimator using the Hilbert transform approach.
 * Pure function — no DOM, no network, no side effects.
 */

import { fft, ifftComplex, nextPow2 } from './fft';
import { welch } from './welch';
import type { Spectrum } from '../types';

/**
 * Candidate frequency bands for kurtosis-based band selection.
 * Each entry is [fLo, fHi] in Hz.
 */
const CANDIDATE_BANDS: Array<[number, number]> = [
  [500, 1500],
  [1000, 3000],
  [2000, 5000],
  [3000, 8000],
  [5000, 12000],
  [8000, 18000],
];

/**
 * Compute the kurtosis of an array: E[(v-μ)^4] / E[(v-μ)^2]^2
 * Operates on a centered (zero-mean) array for efficiency.
 */
function kurtosisOfCentered(v: Float64Array): number {
  const n = v.length;
  if (n === 0) return 0;

  let sum2 = 0;
  let sum4 = 0;
  for (let i = 0; i < n; i++) {
    const vi = v[i];
    const vi2 = vi * vi;
    sum2 += vi2;
    sum4 += vi2 * vi2;
  }
  const m2 = sum2 / n;
  if (m2 === 0) return 0;
  const m4 = sum4 / n;
  return m4 / (m2 * m2);
}

/**
 * Envelope spectrum via Hilbert bandpass approach.
 *
 * Algorithm:
 * 1. Compute forward FFT of zero-padded signal ONCE.
 * 2. For each candidate band, construct the analytic signal via the
 *    one-sided spectrum technique (Hilbert transform in frequency domain).
 * 3. Select the band with maximum kurtosis of the centered real part.
 * 4. Compute envelope as magnitude of best band's complex analytic signal.
 * 5. Return welch(envelope - mean(envelope), fs) with band and kurtosis metadata.
 */
export function envelopeSpectrum(
  x: Float32Array | Float64Array,
  fs: number,
): Spectrum & { band: [number, number]; kurtosis: number } {
  const xLen = x.length;
  if (xLen === 0) {
    return { f: new Float64Array(0), S: new Float64Array(0), df: 0, band: [0, 0], kurtosis: 0 };
  }
  const N_zp = nextPow2(xLen);

  // --- Step 1: Compute forward FFT once on zero-padded signal ---
  const xPadded = new Float64Array(N_zp);
  for (let i = 0; i < xLen; i++) xPadded[i] = x[i];

  const { re: Xre, im: Xim } = fft(xPadded);

  // --- Step 2: Filter and select bands ---
  const nyquistMax = 0.45 * fs;

  // Filter candidate bands
  const keptBands: Array<[number, number]> = [];
  for (const [fLo, fHiRaw] of CANDIDATE_BANDS) {
    const fHi = Math.min(fHiRaw, nyquistMax);
    if (fHi - fLo >= 500) {
      keptBands.push([fLo, fHi]);
    }
  }

  // If no bands are valid (very low sample rate), use full band
  if (keptBands.length === 0) {
    keptBands.push([0, nyquistMax]);
  }

  // --- Step 3: Evaluate kurtosis for each band ---
  let bestKurtosis = -Infinity;
  let bestBandIdx = 0;

  // Keep only the best band's analytic signal (copied) to bound memory.
  let bestRe = new Float64Array(0);
  let bestIm = new Float64Array(0);

  const half = N_zp / 2;

  for (let bandIdx = 0; bandIdx < keptBands.length; bandIdx++) {
    const [fLo, fHi] = keptBands[bandIdx];

    const iLo = Math.ceil((fLo * N_zp) / fs);
    const iHi = Math.floor((fHi * N_zp) / fs);

    // Copy X into Y
    const Yre = new Float64Array(Xre);
    const Yim = new Float64Array(Xim);

    // Zero bins outside the band
    for (let k = 0; k < iLo; k++) {
      Yre[k] = 0;
      Yim[k] = 0;
    }
    for (let k = iHi + 1; k < N_zp; k++) {
      Yre[k] = 0;
      Yim[k] = 0;
    }

    // Double positive frequency bins 1..N/2-1 (Hilbert transform gain ×2)
    for (let k = 1; k < half; k++) {
      Yre[k] *= 2;
      Yim[k] *= 2;
    }

    // Zero negative frequency bins N/2+1..N-1
    for (let k = half + 1; k < N_zp; k++) {
      Yre[k] = 0;
      Yim[k] = 0;
    }

    // Inverse FFT to get the complex analytic signal
    const { re: aRe, im: aIm } = ifftComplex(Yre, Yim);

    // Trim to original signal length
    const aReTrimmed = aRe.subarray(0, xLen);
    const aImTrimmed = aIm.subarray(0, xLen);


    // Kurtosis on centered real part of the analytic signal
    const v = aReTrimmed;
    let mu = 0;
    for (let i = 0; i < xLen; i++) mu += v[i];
    mu /= xLen;

    const vCentered = new Float64Array(xLen);
    for (let i = 0; i < xLen; i++) vCentered[i] = v[i] - mu;

    const kurt = kurtosisOfCentered(vCentered);

    if (kurt > bestKurtosis) {
      bestKurtosis = kurt;
      bestBandIdx = bandIdx;
      bestRe = aReTrimmed.slice();
      bestIm = aImTrimmed.slice();
    }
  }

  // --- Step 4: Compute envelope from best band ---
  const bestBand = keptBands[bestBandIdx];

  const e = new Float64Array(xLen);
  for (let i = 0; i < xLen; i++) {
    const re = bestRe[i];
    const im = bestIm[i];
    e[i] = Math.sqrt(re * re + im * im);
  }

  // Subtract mean of envelope
  let eMean = 0;
  for (let i = 0; i < xLen; i++) eMean += e[i];
  eMean /= xLen;
  for (let i = 0; i < xLen; i++) e[i] -= eMean;

  // --- Step 5: Welch spectrum of the mean-subtracted envelope ---
  const envSpectrum = welch(e, fs);

  return {
    ...envSpectrum,
    band: bestBand,
    kurtosis: bestKurtosis,
  };
}
