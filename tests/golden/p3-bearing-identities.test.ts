/**
 * tests/golden/p3-bearing-identities.test.ts
 *
 * Golden Property P3 — Bearing kinematic identities
 *
 * Property: for random bearing geometry and shaft frequency,
 *   BPFO + BPFI = n·fr   and   FTF = BPFO / n
 * with relative error < 1e-12.
 *
 * Validates: Requirements 3.11
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { bearingKinematics } from '../../src/dsp/kinematics';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const relErr = (a: number, b: number): number => Math.abs(a - b) / Math.abs(b);

describe('P3 — Bearing identities', () => {
  it('BPFO + BPFI = n·fr and FTF = BPFO / n (relative error < 1e-12)', () => {
    const geometry = fc
      .record({
        n: fc.integer({ min: 4, max: 20 }),
        dMm: fc.double({ min: 2, max: 20, noNaN: true }),
        phiDeg: fc.double({ min: 0, max: 40, noNaN: true }),
        t: fc.double({ min: 0, max: 1, noNaN: true }),
      })
      .map(({ n, dMm, phiDeg, t }) => {
        // DMm > 1.5·dMm, up to 200 (and never below the lower bound)
        const lo = dMm * 1.5;
        const hi = Math.max(200, lo);
        return { n, dMm, DMm: lo + t * (hi - lo), phiDeg };
      });

    fc.assert(
      fc.property(
        geometry,
        fc.double({ min: 5, max: 100, noNaN: true }),
        (bearing, fr) => {
          const { BPFO, BPFI, FTF } = bearingKinematics(bearing, fr);
          const sumOk = relErr(BPFO + BPFI, bearing.n * fr) < 1e-12;
          const ftfOk = relErr(FTF, BPFO / bearing.n) < 1e-12;
          return sumOk && ftfOk;
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
