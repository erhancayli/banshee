/**
 * tests/golden/p7-registry-coverage.test.ts
 *
 * Golden Property P7 — Every registered grimoire detector detects its own ghost
 * and stays silent on a healthy ghost of the same machine.
 *
 * Generic: iterates `registry`. An empty registry passes trivially.
 *
 * Validates: Requirements 3.16, 6.1
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { registry } from '../../src/detectors/registry';
import { analyze } from '../../src/dsp/analyze';
import { makeHealthy } from '../../src/ghosts/healthy';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const FS = 48000;
const DURATION_S = 6;

describe('P7: registry coverage', () => {
  it('registry is an array (trivially true when empty)', () => {
    expect(registry.length).toBeGreaterThanOrEqual(0);
  });

  for (const entry of registry) {
    const id = entry.detector.id;

    it(`${id}: own ghost detected with matching faultId`, () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
          const baseline = analyze(
            Float64Array.from(makeHealthy(entry.profile, FS, DURATION_S, seed + 1000, { snrDb: 10 })),
            FS,
            entry.profile,
          ).features;
          const faulty = analyze(
            Float64Array.from(entry.ghost(seed, {})),
            FS,
            entry.profile,
          );
          const finding = entry.detector.detect(faulty, entry.profile, baseline);
          expect(finding).not.toBeNull();
          expect(finding?.faultId).toBe(id);
        }),
        { numRuns: RUNS, seed: 42 },
      );
    });

    it(`${id}: healthy ghost does not trigger it`, () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
          const baseline = analyze(
            Float64Array.from(makeHealthy(entry.profile, FS, DURATION_S, seed + 1000, { snrDb: 10 })),
            FS,
            entry.profile,
          ).features;
          const healthy = analyze(
            Float64Array.from(makeHealthy(entry.profile, FS, DURATION_S, seed + 2000, { snrDb: 10 })),
            FS,
            entry.profile,
          );
          expect(entry.detector.detect(healthy, entry.profile, baseline)).toBeNull();
        }),
        { numRuns: RUNS, seed: 42 },
      );
    });
  }
});
