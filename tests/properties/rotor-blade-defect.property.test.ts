/**
 * Property tests for grimoire page `rotor-blade-defect`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { registry } from '../../src/detectors/registry';
import { rotorBladeDefect } from '../../src/detectors/rotor-blade-defect';
import { makeRotorBladeDefect, rotorGhostParams } from '../../src/ghosts/rotor-blade-defect';
import { makeHealthy } from '../../src/ghosts/healthy';
import { analyze } from '../../src/dsp/analyze';
import { mulberry32 } from '../../src/ghosts/prng';
import type { MachineProfile } from '../../src/types';
import { rankedFindings } from '../helpers/shaft';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const FS = 48000;
const DURATION_S = 6;
const HEALTHY_SEEDS = RUNS < 25 ? 10 : 30;

function fan(rpm: number): MachineProfile {
  return { id: 'rbd', name: 'Rotor test fan', type: 'fan', rpmNominal: rpm, lineHz: 50 };
}
function run(x: Float32Array, m: MachineProfile) {
  return analyze(Float64Array.from(x), FS, m);
}

describe('rotor-blade-defect', () => {
  it('is registered', () => {
    expect(registry.some((e) => e.detector.id === 'rotor-blade-defect')).toBe(true);
  });

  it('own ghost is detected and ranked first, g* near the true slowed frequency (900–3600 rpm, SNR −2…10 dB)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 900, max: 3600, noNaN: true }),
        fc.double({ min: -2, max: 10, noNaN: true }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (rpm, snrDb, seed) => {
          const m = fan(rpm);
          const a = run(makeRotorBladeDefect(m, seed, { snrDb }), m);
          const ranked = rankedFindings(a, m);
          expect(ranked[0]?.faultId).toBe('rotor-blade-defect');
          const { gHz } = rotorGhostParams(rpm / 60, seed);
          expect(Math.abs(ranked[0].evidence[0].freqHz - gHz) / gHz).toBeLessThan(0.03);
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('is deterministic: same seed, same signal', () => {
    const m = fan(1450);
    expect(makeRotorBladeDefect(m, 7, { snrDb: 5 })).toEqual(makeRotorBladeDefect(m, 7, { snrDb: 5 }));
  });

  it('healthy ghosts (gain ±6 dB, SNR −5…10 dB) trigger it at most once', () => {
    let hits = 0;
    const details: string[] = [];
    for (let i = 0; i < HEALTHY_SEEDS; i++) {
      const rng = mulberry32(i + 1);
      const rpm = 900 + 2700 * rng();
      const m = fan(rpm);
      const x = makeHealthy(m, FS, DURATION_S, 30_000 + i, { snrDb: -5 + 15 * rng(), gainDb: -6 + 12 * rng() });
      if (rotorBladeDefect.detect(run(x, m), m)) {
        hits++;
        details.push(`case ${i}: rpm=${rpm.toFixed(0)}`);
      }
    }
    expect(hits, details.join('\n')).toBeLessThanOrEqual(1);
  });

  it('ghosts of the other registered faults do not rank it first', () => {
    const offenders: string[] = [];
    for (const e of registry) {
      if (e.detector.id === 'rotor-blade-defect') continue;
      const baseline = analyze(Float64Array.from(makeHealthy(e.profile, FS, DURATION_S, 777, { snrDb: 10 })), FS, e.profile).features;
      for (let seed = 1; seed <= RUNS; seed++) {
        const a = run(e.ghost(seed, {}), e.profile);
        if (rankedFindings(a, e.profile, baseline)[0]?.faultId === 'rotor-blade-defect') {
          offenders.push(`${e.detector.id} seed=${seed}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('works without a baseline', () => {
    const m = fan(1450);
    expect(rotorBladeDefect.detect(run(makeRotorBladeDefect(m, 3), m), m)).not.toBeNull();
  });

  it('stays silent when the baseline already shows the same comb, fires when it does not', () => {
    const m = fan(1450);
    const faulty = run(makeRotorBladeDefect(m, 3), m);
    const own = faulty.features.rotorComb!;
    expect(own.fires).toBe(true);
    const sameComb = { ...faulty.features };
    expect(rotorBladeDefect.detect(faulty, m, sameComb)).toBeNull();
    const farComb = { ...faulty.features, rotorComb: { ...own, g: own.g * 1.2 } };
    expect(rotorBladeDefect.detect(faulty, m, farComb)).not.toBeNull();
    const { rotorComb: _omit, ...noEnvData } = faulty.features;
    expect(rotorBladeDefect.detect(faulty, m, noEnvData)).not.toBeNull();
  });
});
