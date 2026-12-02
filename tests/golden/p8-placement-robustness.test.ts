/**
 * tests/golden/p8-placement-robustness.test.ts
 *
 * Golden Property P8 — Placement robustness
 *
 * Property: a healthy ghost compared with a healthy baseline of the same
 * machine, re-recorded with an overall gain change of up to ±6 dB, a different
 * noise seed and independent noise SNR, never raises a shaft finding.
 *
 * Generic over the registry: every entry whose detector family is 'shaft'.
 * With no shaft entries the property holds trivially.
 *
 * Validates: Requirements 6.1
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { analyze } from '../../src/dsp/analyze';
import { makeHealthy } from '../../src/ghosts';
import { registry } from '../../src/detectors/registry';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const FS = 48000;
const DURATION_S = 6;

describe('P8 — Placement robustness', () => {
  const shaftEntries = registry.filter((e) => e.detector.family === 'shaft');

  it('healthy re-recording (gain ±6 dB, new noise) never raises a shaft finding', () => {
    if (shaftEntries.length === 0) {
      expect(true).toBe(true);
      return;
    }
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2 ** 31 - 1 }),
        fc.integer({ min: 1, max: 2 ** 31 - 1 }),
        fc.double({ min: -6, max: 6, noNaN: true }),
        fc.double({ min: -5, max: 10, noNaN: true }),
        fc.double({ min: -5, max: 10, noNaN: true }),
        (seedA, seedB, gainDb, snrA, snrB) => {
          for (const entry of shaftEntries) {
            const base = analyze(
              Float64Array.from(
                makeHealthy(entry.profile, FS, DURATION_S, seedA, { snrDb: snrA }),
              ),
              FS,
              entry.profile,
            );
            const second = analyze(
              Float64Array.from(
                makeHealthy(entry.profile, FS, DURATION_S, seedB + 1, {
                  gainDb,
                  snrDb: snrB,
                }),
              ),
              FS,
              entry.profile,
            );
            if (entry.detector.detect(second, entry.profile, base.features) !== null) {
              return false;
            }
          }
          return true;
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
