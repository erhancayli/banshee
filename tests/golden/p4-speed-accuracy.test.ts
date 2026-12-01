/**
 * tests/golden/p4-speed-accuracy.test.ts
 *
 * Golden Property P4 — Speed estimation accuracy
 *
 * Property: for a harmonic series k=1..5 with the fundamental attenuated up
 * to 30 dB (emulating phone microphone roll-off), and a nominal speed within
 * ±10 % of the true shaft frequency (fr ∈ [10, 50] Hz), `estimateSpeed`
 * returns `confidence: 'high'` and a value within ±0.5 % of truth.
 *
 * Uses fs = 48000, 6-second signal (288000 samples).
 *
 * Validates: Requirements 3.9
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { welch } from '../../src/dsp/welch';
import { estimateSpeed } from '../../src/dsp/speed';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const FS = 48000;
const DURATION_S = 6;
const N_SAMPLES = Math.round(FS * DURATION_S); // 288000

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a 6-second harmonic series signal at the given shaft frequency.
 * k=1 is attenuated by `attenuationDb` dB; k=2..5 are at full amplitude A.
 * Phases are fixed (zero) for determinism.
 */
function makeHarmonicSignal(fr: number, attenuationDb: number): Float64Array {
  const A = 0.1;
  const att1 = A * Math.pow(10, -attenuationDb / 20); // attenuated fundamental
  const x = new Float64Array(N_SAMPLES);
  const twoPiOverFs = (2 * Math.PI) / FS;

  for (let n = 0; n < N_SAMPLES; n++) {
    const t = n * twoPiOverFs;
    x[n] =
      att1 * Math.sin(1 * fr * t) +
      A    * Math.sin(2 * fr * t) +
      A    * Math.sin(3 * fr * t) +
      A    * Math.sin(4 * fr * t) +
      A    * Math.sin(5 * fr * t);
  }
  return x;
}

// ---------------------------------------------------------------------------
// Property P4 — Speed estimation accuracy
// ---------------------------------------------------------------------------

describe('P4 — Speed estimation accuracy', () => {
  it(
    'returns confidence high and speed within ±0.5% with attenuated fundamental and ±10% nominal error',
    () => {
      fc.assert(
        fc.property(
          // True shaft frequency: fr ∈ [10, 50] Hz
          fc.double({ min: 10, max: 50, noNaN: true }),
          // Fundamental attenuation: 0..30 dB
          fc.double({ min: 0, max: 30, noNaN: true }),
          // Nominal offset: ±10% of truth
          fc.double({ min: -0.10, max: 0.10, noNaN: true }),
          (fr, attenuationDb, perturbation) => {
            const signal = makeHarmonicSignal(fr, attenuationDb);
            const spectrum = welch(signal, FS);
            const nominalHz = fr * (1 + perturbation);

            const result = estimateSpeed(spectrum, nominalHz, 50);

            // Must return high confidence
            if (result.confidence !== 'high') return false;

            // Must be within ±0.5% of true speed
            const relErr = Math.abs(result.speedHz - fr) / fr;
            return relErr < 0.005;
          },
        ),
        { numRuns: RUNS, seed: 42 },
      );
    },
  );
});
