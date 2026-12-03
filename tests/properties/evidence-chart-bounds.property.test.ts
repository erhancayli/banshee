/**
 * Property 5: Evidence chart points stay in bounds.
 * **Validates: Requirements 11.5, 11.7**
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { markerPoint, spectrumPoints } from '../../src/components/EvidenceChart';
import type { Marker } from '../../src/components/EvidenceChart';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const special = fc.constantFrom(0, NaN, Infinity, -Infinity, -1, 1e-300);
const amplitude = fc.oneof(
  { weight: 3, arbitrary: fc.double({ min: 0, max: 1e6, noNaN: true }) },
  { weight: 1, arbitrary: special },
);
const frequency = fc.oneof(
  { weight: 4, arbitrary: fc.double({ min: 0, max: 25000, noNaN: true }) },
  { weight: 1, arbitrary: special },
);

const markerArb: fc.Arbitrary<Marker> = fc.record({
  label: fc.string({ maxLength: 8 }),
  freqHz: frequency,
  accent: fc.constantFrom('watch' as const, 'alarm' as const, 'neutral' as const),
});

describe('Property 5: Evidence chart points stay in bounds', () => {
  it('keeps every plotted point and marker inside the drawing area', () => {
    fc.assert(
      fc.property(
        fc.array(fc.tuple(frequency, amplitude), { minLength: 0, maxLength: 200 }),
        fc.double({ min: 1, max: 5000, noNaN: true }),
        fc.double({ min: 1.01, max: 20, noNaN: true }),
        fc.integer({ min: 50, max: 800 }),
        fc.integer({ min: 40, max: 600 }),
        fc.array(markerArb, { maxLength: 8 }),
        (bins, lo, ratio, w, h, markers) => {
          const f = Float64Array.from(bins.map((b) => b[0]));
          const S = Float64Array.from(bins.map((b) => b[1]));
          const spectrum = { f, S, df: 1 };
          const range: [number, number] = [lo, lo * ratio];
          const inside = (p: { x: number; y: number }) =>
            Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;

          for (const p of spectrumPoints(spectrum, range, w, h)) expect(inside(p)).toBe(true);
          for (const m of markers) expect(inside(markerPoint(spectrum, range, m, w, h))).toBe(true);
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
