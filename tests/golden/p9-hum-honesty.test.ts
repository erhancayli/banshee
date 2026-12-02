/**
 * tests/golden/p9-hum-honesty.test.ts
 *
 * Golden Property P9 — Mains-hum honesty
 *
 * Property: healthy ghosts at 980–2970 rpm on a 50 Hz grid, with the 1×
 * attenuated by 25 dB (phone-microphone roll-off) and the 100 Hz hum present,
 * nominal speed off by up to ±10 %: every 'high' estimate is within 0.5 % of
 * the true speed, and every 'low' estimate satisfies
 * |error| ≤ max(3 %, nominal error + 0.5 %), nominal error = |nominalHz − trueHz| / trueHz.
 *
 * Spec decision (tech.md step 7 / property 9): 'low' means "I could not measure
 * the speed, so I fall back to the nameplate", so it must never be worse than
 * the nameplate. Reason: a 2-pole motor at ~2970 rpm with its 2× inside the
 * masked 100 Hz hum carries no speed information, so the nameplate fallback is
 * the honest answer.
 *
 * Uses fs = 48000, 6-second signals.
 *
 * Validates: Requirements 3.9, 6.1
 */

import { describe, it } from 'vitest';
import * as fc from 'fast-check';
import { welch } from '../../src/dsp/welch';
import { estimateSpeed } from '../../src/dsp/speed';
import { makeHealthy } from '../../src/ghosts';
import type { MachineProfile } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const FS = 48000;
const DURATION_S = 6;
const RPM_CHOICES = [980, 1000, 1350, 1450, 1480, 1500, 2900, 2950, 2970];

describe('P9 — Mains-hum honesty', () => {
  it(
    "'high' within 0.5 % of true speed; 'low' within max(3 %, nominal error + 0.5 %)",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom(...RPM_CHOICES),
          // rpm jitter ±1 %
          fc.double({ min: -0.01, max: 0.01, noNaN: true }),
          fc.double({ min: -5, max: 10, noNaN: true }),
          // nominal speed error ±10 % of truth
          fc.double({ min: -0.1, max: 0.1, noNaN: true }),
          fc.integer({ min: 1, max: 2 ** 31 - 1 }),
          (rpmBase, rpmJitter, snrDb, nominalErr, seed) => {
            const rpm = rpmBase * (1 + rpmJitter);
            const trueHz = rpm / 60;
            const profile: MachineProfile = {
              id: 'p9',
              name: 'P9 ghost',
              type: 'motor',
              rpmNominal: rpm,
              lineHz: 50,
            };
            const x = makeHealthy(profile, FS, DURATION_S, seed, {
              snrDb,
              fundamentalAttenuationDb: 25,
            });
            const raw = welch(Float64Array.from(x), FS);
            const nominalHz = trueHz * (1 + nominalErr);

            const r = estimateSpeed(raw, nominalHz, 50);
            const relErr = Math.abs(r.speedHz - trueHz) / trueHz;
            const nominalRelErr = Math.abs(nominalHz - trueHz) / trueHz;
            return r.confidence === 'high'
              ? relErr < 0.005
              : relErr <= Math.max(0.03, nominalRelErr + 0.005);
          },
        ),
        { numRuns: RUNS, seed: 42 },
      );
    },
  );
});
