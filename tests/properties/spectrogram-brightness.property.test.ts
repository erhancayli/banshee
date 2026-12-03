/**
 * Property 8: Spectrogram brightness mapping is bounded.
 * **Validates: Requirements 5.7**
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { brightness } from '../../src/components/Spectrogram';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const special = fc.constantFrom(0, -0, NaN, Infinity, -Infinity, -1, 1e-300, 1e300, Number.MIN_VALUE);
const value = fc.oneof(
  { weight: 3, arbitrary: fc.double({ min: -1e6, max: 1e6, noNaN: true }) },
  { weight: 1, arbitrary: special },
);

describe('Property 8: brightness mapping is bounded', () => {
  it('returns a finite value in [0, 1] for any magnitude and reference', () => {
    fc.assert(
      fc.property(value, value, (m, ref) => {
        const b = brightness(m, ref);
        expect(Number.isFinite(b)).toBe(true);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThanOrEqual(1);
      }),
      { numRuns: RUNS, seed: 42 },
    );
  });

  it('stays bounded for any range argument too', () => {
    fc.assert(
      fc.property(value, value, value, (m, ref, range) => {
        const b = brightness(m, ref, range);
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThanOrEqual(1);
      }),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
