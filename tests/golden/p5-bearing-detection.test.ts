/**
 * tests/golden/p5-bearing-detection.test.ts
 *
 * Golden Property P5 — Bearing detection
 *
 * Property: for random fr ∈ [10, 50] Hz, fRes ∈ [2500, 7000] Hz, SNR ∈ [-10, 10] dB
 * and a nominal speed within ±3 % of truth, a 6-second 48 kHz outer-race ghost
 * scores BPFO above the CFAR threshold and at least as high as BPFI; an inner-race
 * ghost scores BPFI above the threshold and at least as high as BPFO.
 *
 * Validates: Requirements 3.6, 3.12, 6.1
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { analyze } from '../../src/dsp/analyze';
import { makeBearingFault } from '../../src/ghosts/bearing';
import type { MachineProfile } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const FS = 48000;
const DURATION_S = 6;

const BEARING = { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205' };

function profileFor(rpm: number): MachineProfile {
  return {
    id: 'p5',
    name: 'P5 machine',
    type: 'motor',
    rpmNominal: rpm,
    lineHz: 50,
    bearing: BEARING,
  };
}

function check(
  faultType: 'BPFO' | 'BPFI',
  fr: number,
  fRes: number,
  snrDb: number,
  perturbation: number,
  seed: number,
): boolean {
  const trueRpm = fr * 60;
  const x = makeBearingFault(profileFor(trueRpm), FS, DURATION_S, seed, faultType, fRes, snrDb);
  const analysis = analyze(Float64Array.from(x), FS, profileFor(trueRpm * (1 + perturbation)));
  const b = analysis.features.bearing;
  if (!b) return false;
  const own = faultType === 'BPFO' ? b.scores.BPFO.score : b.scores.BPFI.score;
  const other = faultType === 'BPFO' ? b.scores.BPFI.score : b.scores.BPFO.score;
  return own > b.threshold && own >= other;
}

const arbs = [
  fc.double({ min: 10, max: 50, noNaN: true }),
  fc.double({ min: 2500, max: 7000, noNaN: true }),
  fc.double({ min: -10, max: 10, noNaN: true }),
  fc.double({ min: -0.03, max: 0.03, noNaN: true }),
  fc.integer({ min: 1, max: 1_000_000 }),
] as const;

describe('P5 — Bearing detection', () => {
  it('outer-race ghost: BPFO above threshold and ranked first', () => {
    fc.assert(
      fc.property(...arbs, (fr, fRes, snr, pert, seed) =>
        check('BPFO', fr, fRes, snr, pert, seed),
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('inner-race ghost: BPFI above threshold and ranked first', () => {
    fc.assert(
      fc.property(...arbs, (fr, fRes, snr, pert, seed) =>
        check('BPFI', fr, fRes, snr, pert, seed),
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
