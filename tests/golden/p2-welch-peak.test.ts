/**
 * tests/golden/p2-welch-peak.test.ts
 *
 * Golden Property P2 — Welch peak localization
 *
 * Property: for a pure tone at random f0 ∈ [20, 0.4·fs], the bin with the
 * highest amplitude in the Welch spectrum is within ±1 bin of the bin
 * nearest to f0.
 *
 * Validates: Requirements 3.5
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { welch } from '../../src/dsp/welch';
import { nextPow2 } from '../../src/dsp/fft';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

// ---------------------------------------------------------------------------
// Property P2 — Welch peak localization
// ---------------------------------------------------------------------------

describe('P2 — Welch peak localization', () => {
  it(
    'pure tone peak is within ±1 bin of f0',
    () => {
      fc.assert(
        fc.property(
          // Sample rate: pick from common values so nper stays tractable
          fc.constantFrom(44100, 48000, 16000, 22050),
          // f0: continuous in [20, 0.4·fs]; bind to fs via chain below
          fc.double({ min: 0, max: 1, noNaN: true }),
          (fs, t) => {
            const nper = nextPow2(Math.round(fs * 1.0));
            const df = fs / nper;

            // Map t ∈ [0,1) → f0 ∈ [20, 0.4·fs]
            const fLow = 20;
            const fHigh = 0.4 * fs;
            const f0 = fLow + t * (fHigh - fLow);

            // Two full Welch segments (guarantees at least one complete segment
            // even when the overlap logic discards the partial tail)
            const nSamples = 2 * nper;
            const x = new Float64Array(nSamples);
            const twoPiF0overFs = (2 * Math.PI * f0) / fs;
            for (let n = 0; n < nSamples; n++) {
              x[n] = Math.sin(twoPiF0overFs * n);
            }

            const { S } = welch(x, fs);

            // Find the peak bin (argmax over all bins)
            let peakBin = 0;
            for (let k = 1; k < S.length; k++) {
              if (S[k] > S[peakBin]) peakBin = k;
            }

            // Expected bin: nearest bin to f0
            const expectedBin = Math.round(f0 / df);

            return Math.abs(peakBin - expectedBin) <= 1;
          },
        ),
        { numRuns: RUNS, seed: 42 },
      );
    },
  );
});
