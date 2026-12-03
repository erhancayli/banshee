/**
 * Property tests for grimoire page `misalignment`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { registry } from '../../src/detectors/registry';
import { misalignment } from '../../src/detectors/misalignment';
import { makeMisalignmentGhost } from '../../src/ghosts/misalignment';
import {
  RUNS, RPM_MIN, RPM_MAX, motor, analyzeSignal, healthyBaseline, rankedFindings,
  healthyHits, otherGhostsRankingFirst,
} from '../helpers/shaft';

describe('misalignment', () => {
  it('is registered', () => {
    expect(registry.some((e) => e.detector.id === 'misalignment')).toBe(true);
  });

  it('own ghost is detected and ranked first (600–2900 rpm, SNR −5…10 dB, gain ±6 dB, nominal ±3 %)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: RPM_MIN, max: RPM_MAX, noNaN: true }),
        fc.double({ min: -5, max: 10, noNaN: true }),
        fc.double({ min: -5, max: 10, noNaN: true }),
        fc.double({ min: -6, max: 6, noNaN: true }),
        fc.double({ min: -0.03, max: 0.03, noNaN: true }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (rpm, snrNow, snrBase, gainDb, pert, seed) => {
          const trueM = motor(rpm);
          const m = motor(rpm * (1 + pert));
          const baseline = healthyBaseline(m, seed + 5000, snrBase);
          const a = analyzeSignal(makeMisalignmentGhost(trueM, seed, { snrDb: snrNow, gainDb }), m);
          const ranked = rankedFindings(a, m, baseline);
          expect(ranked[0]?.faultId).toBe('misalignment');
          expect(ranked[0].alsoPossible).toBeUndefined();
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('severity follows −d12: watch below 10 dB, alarm from 10 dB', () => {
    const m = motor(1450);
    const baseline = healthyBaseline(m, 11, 10);
    const weak = misalignment.detect(analyzeSignal(makeMisalignmentGhost(m, 3, { amplitude: 0.08 }), m), m, baseline);
    const strong = misalignment.detect(analyzeSignal(makeMisalignmentGhost(m, 3, { amplitude: 0.3 }), m), m, baseline);
    expect(weak).not.toBeNull();
    expect(strong).not.toBeNull();
    expect(weak!.severity).toBe(weak!.score >= 10 ? 'alarm' : 'watch');
    expect(strong!.severity).toBe('alarm');
    expect(strong!.score).toBeGreaterThan(weak!.score);
  });

  it('healthy re-recordings (gain ±6 dB, new noise) trigger it at most once', () => {
    const { hits, details } = healthyHits('misalignment');
    expect(hits, details.join('\n')).toBeLessThanOrEqual(1);
  });

  it('ghosts of the other registered faults do not rank it first', () => {
    expect(otherGhostsRankingFirst('misalignment')).toEqual([]);
  });

  it('needs a baseline: silent without one', () => {
    const m = motor(1450);
    const a = analyzeSignal(makeMisalignmentGhost(m, 5, { amplitude: 0.3 }), m);
    expect(misalignment.detect(a, m)).toBeNull();
  });
});
