/**
 * Property 1: WAV round trip.
 * **Validates: Requirements 7.6**
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { parseWav, encodeWav } from '../../src/audio/wav';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

describe('Property 1: WAV round trip', () => {
  it('preserves fs and samples within 1/32768', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: -1, max: 1, noNaN: true }), { maxLength: 500 }),
        fc.constantFrom(8000, 16000, 22050, 44100, 48000, 96000),
        (values, fs) => {
          const x = new Float32Array(values);
          const r = parseWav(encodeWav(x, fs));
          if ('error' in r) throw new Error(r.error);
          expect(r.fs).toBe(fs);
          expect(r.samples.length).toBe(x.length);
          for (let i = 0; i < x.length; i++) {
            expect(Math.abs(r.samples[i] - x[i])).toBeLessThanOrEqual(1 / 32768);
          }
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
