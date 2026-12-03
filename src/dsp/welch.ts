/**
 * src/dsp/welch.ts
 * Welch amplitude spectrum estimator.
 * Pure function — no DOM, no network, no side effects.
 */

import { fft, nextPow2 } from './fft';
import type { Spectrum } from '../types';

/**
 * Welch amplitude spectrum.
 *
 * - Hann window, segment length nper = nextPow2(round(fs)), 50% overlap.
 * - Full segments only; no partial tail segment.
 * - Returns S = sqrt(mean power per bin) and f = k * fs / nper.
 * - Output arrays have length nper/2 + 1 (DC through Nyquist).
 */
export function welch(x: Float32Array | Float64Array, fs: number): Spectrum {
  const nper = nextPow2(Math.round(fs * 1.0));
  const hop = nper / 2;
  const nOut = nper / 2 + 1;

  // Precompute Hann window
  const hann = new Float64Array(nper);
  for (let n = 0; n < nper; n++) {
    hann[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (nper - 1)));
  }

  const accum = new Float64Array(nOut);
  let nseg = 0;

  // Accumulate power across full segments
  const seg = new Float64Array(nper);
  for (let s = 0; s + nper <= x.length; s += hop) {
    for (let n = 0; n < nper; n++) {
      seg[n] = x[s + n] * hann[n];
    }
    const { re, im } = fft(seg);
    for (let k = 0; k < nOut; k++) {
      accum[k] += re[k] * re[k] + im[k] * im[k];
    }
    nseg++;
  }

  // Fallback: signal shorter than nper — zero-pad and do one FFT
  if (nseg === 0) {
    // seg is already zero-initialised; copy x and apply window
    for (let n = 0; n < x.length; n++) {
      seg[n] = x[n] * hann[n];
    }
    // remaining seg[n] for n >= x.length are already 0 from Float64Array init
    const { re, im } = fft(seg);
    for (let k = 0; k < nOut; k++) {
      accum[k] = re[k] * re[k] + im[k] * im[k];
    }
    nseg = 1;
  }

  // Build output arrays
  const df = fs / nper;
  const S = new Float64Array(nOut);
  const f = new Float64Array(nOut);
  for (let k = 0; k < nOut; k++) {
    S[k] = Math.sqrt(accum[k] / nseg);
    f[k] = k * df;
  }

  return { f, S, df };
}
