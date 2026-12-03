/**
 * Property 2: Spectrum thinning preserves the maximum.
 * **Validates: Requirements 8.4, 8.5, 8.6**
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { thinSpectrum } from '../../src/workers/thin';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

describe('Property 2: Spectrum thinning preserves the maximum', () => {
  it('keeps the maximum and at most 8192 points', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 1000, noNaN: true }), { minLength: 1, maxLength: 30000 }),
        fc.double({ min: 0.1, max: 5, noNaN: true }),
        (values, df) => {
          const n = values.length;
          const f = new Float64Array(n);
          for (let i = 0; i < n; i++) f[i] = i * df;
          const S = Float64Array.from(values);
          const t = thinSpectrum({ f, S, df });
          expect(Math.max(...t.S)).toBe(Math.max(...S));
          expect(t.S.length).toBeLessThanOrEqual(8192);
          expect(t.f.length).toBe(t.S.length);
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
