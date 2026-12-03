/**
 * Property tests for grimoire page `mechanical-looseness`.
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { registry } from '../../src/detectors/registry';
import { mechanicalLooseness } from '../../src/detectors/mechanical-looseness';
import { makeMechanicalLooseness } from '../../src/ghosts/mechanical-looseness';
import {
  RUNS, RPM_MIN, RPM_MAX, motor, analyzeSignal, healthyBaseline, rankedFindings,
  healthyHits, otherGhostsRankingFirst,
} from '../helpers/shaft';

describe('mechanical-looseness', () => {
  it('is registered', () => {
    expect(registry.some((e) => e.detector.id === 'mechanical-looseness')).toBe(true);
  });

  it('own ghost is detected and ranked first; imbalance/misalignment are only "also possible"', () => {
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
          const a = analyzeSignal(makeMechanicalLooseness(trueM, seed, { snrDb: snrNow, gainDb }), m);
          const ranked = rankedFindings(a, m, baseline);
          expect(ranked[0]?.faultId).toBe('mechanical-looseness');
          expect(ranked[0].alsoPossible).toBeUndefined();
          for (const f of ranked.slice(1)) {
            if (f.faultId === 'imbalance' || f.faultId === 'misalignment') {
              expect(f.alsoPossible).toBe(true);
            }
          }
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('the page ghost (8 new harmonics + 0.5×) is an alarm with its strong orders as evidence', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 1_000_000 }), (seed) => {
        const m = motor(1450);
        const baseline = healthyBaseline(m, seed + 5000, 10);
        const a = analyzeSignal(makeMechanicalLooseness(m, seed, { snrDb: 10 }), m);
        const f = mechanicalLooseness.detect(a, m, baseline);
        expect(f).not.toBeNull();
        // the ghost adds 8 harmonics (3..10) and a 0.5× tone, so this is an alarm
        expect(f!.severity).toBe('alarm');
        expect(f!.evidence.length).toBeGreaterThanOrEqual(5);
      }),
      { numRuns: Math.min(RUNS, 5), seed: 42 },
    );
  });

  it('healthy re-recordings (gain ±6 dB, new noise) trigger it at most once', () => {
    const { hits, details } = healthyHits('mechanical-looseness');
    expect(hits, details.join('\n')).toBeLessThanOrEqual(1);
  });

  it('ghosts of the other registered faults do not rank it first', () => {
    expect(otherGhostsRankingFirst('mechanical-looseness')).toEqual([]);
  });

  it('needs a baseline: silent without one', () => {
    const m = motor(1450);
    const a = analyzeSignal(makeMechanicalLooseness(m, 5), m);
    expect(mechanicalLooseness.detect(a, m)).toBeNull();
  });
});
