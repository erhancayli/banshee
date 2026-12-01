/**
 * tests/golden/p1-fft-roundtrip.test.ts
 *
 * Golden Property P1 — FFT round-trip and Parseval
 *
 * Property 1a (round-trip): for any Float64Array x of length up to 2^16,
 *   max |ifft(fft(x).re, fft(x).im)[n] − x[n]| < 1e-9
 *
 * Property 1b (Parseval): Σ|X[k]|²/N ≈ Σx[n]²  within relative error 1e-6
 *
 * Validates: Requirements 3.2, 3.3
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { fft, ifft } from '../../src/dsp/fft';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Maximum absolute error between two equal-length arrays. */
function maxAbsErr(a: Float64Array, b: Float64Array): number {
  let err = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > err) err = d;
  }
  return err;
}

/**
 * Arbitrary that generates Float64Array of random length 1..2^16.
 * Values are uniform in [-1, 1] to stay well-scaled numerically.
 */
const float64ArrayArb = fc
  .integer({ min: 1, max: 65536 })
  .chain(len =>
    fc
      .array(fc.double({ min: -1, max: 1, noNaN: true, noDefaultInfinity: true }), {
        minLength: len,
        maxLength: len,
      })
      .map(arr => new Float64Array(arr)),
  );

// ---------------------------------------------------------------------------
// Property 1a — Round-trip
// ---------------------------------------------------------------------------

describe('P1a — FFT round-trip', () => {
  it(
    'ifft(fft(x)) reconstructs x with max absolute error < 1e-9',
    () => {
      fc.assert(
        fc.property(float64ArrayArb, x => {
          const { re, im } = fft(x);
          const recovered = ifft(re, im);

          // `recovered` has length N = nextPow2(x.length) ≥ x.length.
          // Compare only the original x.length samples; the zero-padded
          // tail of `recovered` is expected to be numerically zero as well,
          // but the round-trip guarantee is defined over the input domain.
          const err = maxAbsErr(x, recovered.subarray(0, x.length));
          return err < 1e-9;
        }),
        { numRuns: RUNS, seed: 42 },
      );
    },
  );
});

// ---------------------------------------------------------------------------
// Property 1b — Parseval
// ---------------------------------------------------------------------------

describe('P1b — Parseval', () => {
  it(
    'Σ|X[k]|²/N equals Σx[n]² within relative error 1e-6',
    () => {
      fc.assert(
        fc.property(float64ArrayArb, x => {
          const { re, im } = fft(x);
          const N = re.length;

          // Energy in the frequency domain: Σ|X[k]|² / N
          let freqEnergy = 0;
          for (let k = 0; k < N; k++) {
            freqEnergy += re[k] * re[k] + im[k] * im[k];
          }
          freqEnergy /= N;

          // Energy in the time domain: Σx[n]²
          // (The zero-padded tail contributes 0, so we only sum over x.length.)
          let timeEnergy = 0;
          for (let n = 0; n < x.length; n++) {
            timeEnergy += x[n] * x[n];
          }

          // Avoid division-by-zero for an all-zero input.
          const denom = timeEnergy || 1;
          const relErr = Math.abs(freqEnergy - timeEnergy) / denom;
          return relErr < 1e-6;
        }),
        { numRuns: RUNS, seed: 42 },
      );
    },
  );
});
