/**
 * Property 4: Diagnose health-state monotonicity.
 * Adding a finding never lowers the health state (Silent < Whispering < Wailing).
 * **Validates: Requirements 9.13**
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { healthOf, type HealthState } from '../../src/detectors/diagnose';
import type { Finding } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const RANK: Record<HealthState, number> = { Silent: 0, Whispering: 1, Wailing: 2 };

const findingArb: fc.Arbitrary<Finding> = fc.record(
  {
    faultId: fc.constantFrom('imbalance', 'misalignment', 'mechanical-looseness', 'bearing-outer-race', 'bearing-inner-race'),
    name: fc.constant('Fault'),
    family: fc.constantFrom<Finding['family']>('shaft', 'bearing', 'electrical', 'flow', 'gear'),
    score: fc.double({ min: -99, max: 60, noNaN: true }),
    threshold: fc.double({ min: 0, max: 20, noNaN: true }),
    confidence: fc.double({ min: 0, max: 1, noNaN: true }),
    severity: fc.constantFrom<'watch' | 'alarm'>('watch', 'alarm'),
    evidence: fc.constant([]),
    explanation: fc.constant('x'),
    action: fc.constant('y'),
  },
  { requiredKeys: ['faultId', 'name', 'family', 'score', 'threshold', 'confidence', 'evidence', 'explanation', 'action'] },
);

describe('diagnose health-state monotonicity (Property 4)', () => {
  it('adding a finding never lowers the health state', () => {
    fc.assert(
      fc.property(fc.array(findingArb, { maxLength: 6 }), findingArb, (findings, extra) => {
        const before = RANK[healthOf(findings)];
        const after = RANK[healthOf([...findings, extra])];
        expect(after).toBeGreaterThanOrEqual(before);
        expect(after).toBeGreaterThanOrEqual(1);
      }),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('Silent only for an empty list', () => {
    expect(healthOf([])).toBe('Silent');
  });
});
