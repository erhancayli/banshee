/**
 * Property 3: Diagnose determinism.
 * **Validates: Requirements 9.12**
 */
import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { diagnose } from '../../src/detectors/diagnose';
import type { Analysis, Features, MachineProfile, OrderFeature } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const ORDER_KS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10];

const orderArb: fc.Arbitrary<OrderFeature> = fc.record({
  k: fc.constantFrom(...ORDER_KS),
  levelDb: fc.double({ min: -120, max: 0, noNaN: true }),
  promDb: fc.double({ min: -99, max: 60, noNaN: true }),
});

const scoreArb = fc.record({
  score: fc.double({ min: -99, max: 60, noNaN: true }),
  fStar: fc.double({ min: 1, max: 500, noNaN: true }),
});

const featuresArb: fc.Arbitrary<Features> = fc.record(
  {
    speedHz: fc.double({ min: 5, max: 60, noNaN: true }),
    // empty arrays allowed
    orders: fc.array(orderArb, { minLength: 0, maxLength: 13 }),
    bearing: fc.record({
      threshold: fc.double({ min: 6, max: 20, noNaN: true }),
      scores: fc.record({ BPFO: scoreArb, BPFI: scoreArb }),
    }),
    recordedAt: fc.constant('2024-01-01T00:00:00.000Z'),
  },
  { requiredKeys: ['speedHz', 'orders', 'recordedAt'] }, // bearing may be missing
);

const spectrumArb = fc
  .array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 4, maxLength: 16 })
  .map((vals) => {
    const df = 0.75;
    return {
      f: Float64Array.from(vals, (_, i) => i * df),
      S: Float64Array.from(vals),
      df,
    };
  });

const analysisArb: fc.Arbitrary<Analysis> = fc
  .record({
    features: featuresArb,
    raw: spectrumArb,
    env: spectrumArb,
    speedConfidence: fc.constantFrom<'high' | 'low'>('high', 'low'),
    durationS: fc.double({ min: 1, max: 12, noNaN: true }),
    rmsDbfs: fc.double({ min: -90, max: 0, noNaN: true }),
    clipped: fc.boolean(),
    kurtosis: fc.double({ min: 1, max: 50, noNaN: true }),
  })
  .map((r) => ({
    fs: 48000,
    raw: r.raw,
    env: { ...r.env, band: [1000, 3000] as [number, number], kurtosis: r.kurtosis },
    speedHz: r.features.speedHz,
    speedConfidence: r.speedConfidence,
    quality: { durationS: r.durationS, clipped: r.clipped, rmsDbfs: r.rmsDbfs },
    features: r.features,
  }));

const machineArb: fc.Arbitrary<MachineProfile> = fc.record(
  {
    id: fc.constant('m1'),
    name: fc.constant('Test machine'),
    type: fc.constantFrom<MachineProfile['type']>('motor', 'pump', 'fan', 'gearbox', 'other'),
    rpmNominal: fc.double({ min: 300, max: 3600, noNaN: true }),
    lineHz: fc.constantFrom<50 | 60>(50, 60),
    bearing: fc.record({
      n: fc.integer({ min: 3, max: 20 }),
      dMm: fc.double({ min: 2, max: 10, noNaN: true }),
      DMm: fc.double({ min: 20, max: 80, noNaN: true }),
      phiDeg: fc.double({ min: 0, max: 40, noNaN: true }),
    }),
  },
  { requiredKeys: ['id', 'name', 'type', 'rpmNominal', 'lineHz'] },
);

describe('diagnose determinism (Property 3)', () => {
  it('same inputs give identical diagnoses, including on deep copies', () => {
    fc.assert(
      fc.property(
        analysisArb,
        machineArb,
        fc.option(featuresArb, { nil: undefined }),
        fc.boolean(),
        (a, m, baseline, isSample) => {
          const first = diagnose(a, m, baseline, { isSample });
          const second = diagnose(a, m, baseline, { isSample });
          expect(second).toEqual(first);

          const copy = structuredClone(a);
          const third = diagnose(copy, structuredClone(m), baseline && structuredClone(baseline), { isSample });
          expect(third).toEqual(first);
        },
      ),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
