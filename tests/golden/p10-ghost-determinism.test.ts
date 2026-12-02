/**
 * tests/golden/p10-ghost-determinism.test.ts
 *
 * Golden Property P10 — Ghost determinism
 *
 * Property: every ghost function called twice with the same seed and the same
 * arguments returns byte-identical Float32Arrays. A different seed gives a
 * different signal (random phases / noise are present).
 *
 * Validates: Requirements 4.8
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  makeHealthy,
  makeImbalance,
  makeMisalignment,
  makeLooseness,
  makeBearingFault,
} from '../../src/ghosts';
import type { MachineProfile } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
const FS = 48000;
const DURATION_S = 1;

const profile: MachineProfile = {
  id: 'p10',
  name: 'P10 test machine',
  type: 'motor',
  rpmNominal: 1450,
  lineHz: 50,
  bearing: { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0 },
};

type Opts = { gainDb?: number; snrDb?: number; fundamentalAttenuationDb?: number };
type Gen = (seed: number, o: Opts, A: number, fRes: number) => Float32Array;

const generators: Record<string, Gen> = {
  makeHealthy: (seed, o) => makeHealthy(profile, FS, DURATION_S, seed, o),
  makeImbalance: (seed, o, A) => makeImbalance(profile, FS, DURATION_S, seed, A, o),
  makeMisalignment: (seed, o, A) => makeMisalignment(profile, FS, DURATION_S, seed, A, o),
  makeLooseness: (seed, o) => makeLooseness(profile, FS, DURATION_S, seed, o),
  'makeBearingFault(BPFO)': (seed, o, _A, fRes) =>
    makeBearingFault(profile, FS, DURATION_S, seed, 'BPFO', fRes, o.snrDb ?? -5, {
      gainDb: o.gainDb,
      fundamentalAttenuationDb: o.fundamentalAttenuationDb,
    }),
  'makeBearingFault(BPFI)': (seed, o, _A, fRes) =>
    makeBearingFault(profile, FS, DURATION_S, seed, 'BPFI', fRes, o.snrDb ?? -5, {
      gainDb: o.gainDb,
      fundamentalAttenuationDb: o.fundamentalAttenuationDb,
    }),
};

function identical(a: Float32Array, b: Float32Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

const optionsArb = fc.record({
  gainDb: fc.option(fc.double({ min: -6, max: 6, noNaN: true }), { nil: undefined }),
  snrDb: fc.option(fc.double({ min: -10, max: 20, noNaN: true }), { nil: undefined }),
  fundamentalAttenuationDb: fc.option(fc.double({ min: 0, max: 30, noNaN: true }), {
    nil: undefined,
  }),
});

// Strip undefined keys so "no options" paths are exercised too.
const cleanOpts = (o: Opts): Opts => {
  const r: Opts = {};
  if (o.gainDb !== undefined) r.gainDb = o.gainDb;
  if (o.snrDb !== undefined) r.snrDb = o.snrDb;
  if (o.fundamentalAttenuationDb !== undefined) r.fundamentalAttenuationDb = o.fundamentalAttenuationDb;
  return r;
};

describe('P10 — Ghost determinism', () => {
  for (const [name, gen] of Object.entries(generators)) {
    it(`${name}: same seed + same arguments → byte-identical output`, () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 1_000_000 }),
          optionsArb,
          fc.double({ min: 0.01, max: 0.3, noNaN: true }),
          fc.double({ min: 2500, max: 7000, noNaN: true }),
          (seed, rawOpts, A, fRes) => {
            const o = cleanOpts(rawOpts);
            const x1 = gen(seed, o, A, fRes);
            const x2 = gen(seed, { ...o }, A, fRes);
            return identical(x1, x2);
          },
        ),
        { numRuns: RUNS, seed: 42 },
      );
    });

    it(`${name}: a different seed → a different signal (sanity)`, () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 1_000_000 }),
          fc.double({ min: 0.01, max: 0.3, noNaN: true }),
          fc.double({ min: 2500, max: 7000, noNaN: true }),
          (seed, A, fRes) => {
            // Noise present so that every ghost (incl. bearing) depends on the seed.
            const o: Opts = { snrDb: 5 };
            const x1 = gen(seed, o, A, fRes);
            const x2 = gen(seed + 1000, o, A, fRes);
            return !identical(x1, x2);
          },
        ),
        { numRuns: RUNS, seed: 42 },
      );
    });
  }

  it('sanity: generators return non-empty arrays of the expected length', () => {
    for (const gen of Object.values(generators)) {
      expect(gen(1, {}, 0.1, 4000).length).toBe(FS * DURATION_S);
    }
  });
});
