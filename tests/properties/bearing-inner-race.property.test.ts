/**
 * Property tests for grimoire page `bearing-inner-race`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { registry } from '../../src/detectors/registry';
import { bearingInnerRace } from '../../src/detectors/bearing-inner-race';
import { analyze } from '../../src/dsp/analyze';
import { bearingKinematics } from '../../src/dsp/kinematics';
import { makeBearingInnerRace } from '../../src/ghosts/bearing-inner-race';
import { makeBearingOuterRace } from '../../src/ghosts/bearing-outer-race';
import { makeHealthy, makeImbalance, makeLooseness, makeMisalignment } from '../../src/ghosts';
import type { MachineProfile } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const FS = 48000;
const DURATION_S = 6;
const BEARING = { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205' };

function profileFor(rpm: number): MachineProfile {
  return { id: 'bir', name: 'BIR machine', type: 'motor', rpmNominal: rpm, lineHz: 50, bearing: BEARING };
}

const PROFILE_1450 = profileFor(1450);

describe('bearing-inner-race', () => {
  it('is registered', () => {
    expect(registry.some((e) => e.detector.id === 'bearing-inner-race')).toBe(true);
  });

  it('own ghost is detected and ranked first (600–3000 rpm, SNR −10…10 dB, nominal ±3 %)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 600, max: 3000, noNaN: true }),
        fc.double({ min: -10, max: 10, noNaN: true }),
        fc.double({ min: -0.03, max: 0.03, noNaN: true }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (rpm, snrDb, pert, seed) => {
          const x = makeBearingInnerRace(profileFor(rpm), seed, { snrDb });
          const m = profileFor(rpm * (1 + pert));
          const a = analyze(Float64Array.from(x), FS, m);
          const finding = bearingInnerRace.detect(a, m);
          expect(finding).not.toBeNull();
          expect(finding?.faultId).toBe('bearing-inner-race');
          const b = a.features.bearing!;
          expect(b.scores.BPFI.score).toBeGreaterThan(b.scores.BPFO.score);
          const trueBpfi = bearingKinematics(BEARING, rpm / 60).BPFI;
          expect(Math.abs(finding!.evidence[0].freqHz - trueBpfi) / trueBpfi).toBeLessThan(0.035);
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('healthy ghosts trigger it at most once', () => {
    const snrs = [5, -5, -15];
    const seedCount = RUNS < 25 ? 10 : 50; // same convention as golden P6
    let hits = 0;
    const details: string[] = [];
    snrs.forEach((snrDb, j) => {
      for (let s = 0; s < seedCount; s++) {
        const seed = s + 1000 * j;
        const x = makeHealthy(PROFILE_1450, FS, DURATION_S, seed, { snrDb });
        const a = analyze(Float64Array.from(x), FS, PROFILE_1450);
        if (bearingInnerRace.detect(a, PROFILE_1450)) {
          hits++;
          details.push(`snr=${snrDb} seed=${seed}`);
        }
      }
    });
    expect(hits, details.join('\n')).toBeLessThanOrEqual(1);
  });

  it('outer-race ghosts do not rank it first', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 600, max: 3000, noNaN: true }),
        fc.double({ min: -10, max: 10, noNaN: true }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (rpm, snrDb, seed) => {
          const m = profileFor(rpm);
          const x = makeBearingOuterRace(m, seed, { snrDb });
          const a = analyze(Float64Array.from(x), FS, m);
          expect(bearingInnerRace.detect(a, m)).toBeNull();
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('shaft-fault ghosts do not trigger it (at most 1 hit)', () => {
    let hits = 0;
    const n = Math.max(RUNS, 5);
    for (let s = 1; s <= n; s++) {
      const opts = { snrDb: 5 };
      const sigs = [
        makeImbalance(PROFILE_1450, FS, DURATION_S, s, 0.25, opts),
        makeMisalignment(PROFILE_1450, FS, DURATION_S, s, 0.2, opts),
        makeLooseness(PROFILE_1450, FS, DURATION_S, s, opts),
      ];
      for (const x of sigs) {
        const a = analyze(Float64Array.from(x), FS, PROFILE_1450);
        if (bearingInnerRace.detect(a, PROFILE_1450)) hits++;
      }
    }
    expect(hits).toBeLessThanOrEqual(1);
  });

  it('reports ±1× sidebands as evidence on a clean inner-race ghost', () => {
    const x = makeBearingInnerRace(PROFILE_1450, 11, { snrDb: 10 });
    const a = analyze(Float64Array.from(x), FS, PROFILE_1450);
    const f = bearingInnerRace.detect(a, PROFILE_1450);
    expect(f).not.toBeNull();
    for (const e of f!.evidence.filter((e) => e.label.includes('1×') && e.label.startsWith('BPFI '))) {
      expect(e.promDb).toBeGreaterThanOrEqual(6);
    }
  });

  it('severity: alarm iff confidence >= 0.5 without baseline; baseline growth >= 10 dB gives alarm', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -5, max: 10, noNaN: true }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (snrDb, seed) => {
          const x = makeBearingInnerRace(PROFILE_1450, seed, { snrDb });
          const a = analyze(Float64Array.from(x), FS, PROFILE_1450);
          const f = bearingInnerRace.detect(a, PROFILE_1450);
          expect(f).not.toBeNull();
          expect(f!.severity).toBe(f!.confidence >= 0.5 ? 'alarm' : 'watch');

          const b = a.features.bearing!;
          const lowBase = {
            ...a.features,
            bearing: {
              ...b,
              scores: { ...b.scores, BPFI: { ...b.scores.BPFI, score: b.scores.BPFI.score - 12 } },
            },
          };
          const g = bearingInnerRace.detect(a, PROFILE_1450, lowBase);
          expect(g!.severity).toBe('alarm');
          expect(g!.evidence[0].deltaDb).toBeCloseTo(12, 9);
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('is silent when the machine has no bearing geometry', () => {
    const x = makeBearingInnerRace(PROFILE_1450, 7, { snrDb: 10 });
    const noBearing: MachineProfile = { ...PROFILE_1450, bearing: undefined };
    const a = analyze(Float64Array.from(x), FS, noBearing);
    expect(bearingInnerRace.detect(a, noBearing)).toBeNull();
  });
});