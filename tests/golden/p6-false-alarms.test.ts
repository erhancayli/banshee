/**
 * tests/golden/p6-false-alarms.test.ts
 *
 * Golden Property P6 — No false alarms (via analyze)
 *
 * Healthy ghosts at SNR in {5, -5, -15} dB (6 s, 48 kHz, 6205 motor at 1450 rpm,
 * 50 Hz). Seed count depends on PROPERTY_RUNS:
 *   - fast suite (PROPERTY_RUNS < 25, e.g. 5): seeds 0..9  -> 30 analyze calls
 *   - full suite (PROPERTY_RUNS >= 25):        seeds 0..49 -> 150 analyze calls
 * The total number of cases where BPFO or BPFI score exceeds the CFAR threshold
 * is at most 1.
 *
 * Validates: Requirements 3.12, 6.1 (P6)
 */

import { describe, it, expect } from 'vitest';
import { analyze } from '../../src/dsp/analyze';
import { makeHealthy } from '../../src/ghosts';
import type { MachineProfile } from '../../src/types';

const FS = 48000;
const DURATION_S = 6;
const SNRS = [5, -5, -15];

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const SEED_COUNT = RUNS < 25 ? 10 : 50;

const PROFILE_6205: MachineProfile = {
  id: 'p6',
  name: '6205 motor',
  type: 'motor',
  rpmNominal: 1450,
  lineHz: 50,
  bearing: { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205 (CWRU test-rig geometry)' },
};

describe('P6 — No false alarms', () => {
  it(`at most 1 bearing threshold crossing across ${SEED_COUNT} seeds x 3 SNR levels`, () => {
    let crossings = 0;
    const details: string[] = [];
    SNRS.forEach((snrDb, j) => {
      for (let seed = 0; seed < SEED_COUNT; seed++) {
        // Different ghost seed per SNR level: with the same seed the Gaussian
        // noise is only rescaled, so all three SNR levels would give identical
        // results and the 3 x N cases would not be independent.
        const ghostSeed = seed + 1000 * j;
        const x = makeHealthy(PROFILE_6205, FS, DURATION_S, ghostSeed, { snrDb });
        const a = analyze(Float64Array.from(x), FS, PROFILE_6205);
        const b = a.features.bearing;
        expect(b).toBeDefined();
        if (!b) continue;
        if (b.scores.BPFO.score > b.threshold || b.scores.BPFI.score > b.threshold) {
          crossings++;
          details.push(
            `snr=${snrDb} seed=${ghostSeed} BPFO=${b.scores.BPFO.score.toFixed(2)} BPFI=${b.scores.BPFI.score.toFixed(2)} thr=${b.threshold.toFixed(2)}`,
          );
        }
      }
    });
    expect(crossings, details.join('\n')).toBeLessThanOrEqual(1);
  }, 300_000);
});
