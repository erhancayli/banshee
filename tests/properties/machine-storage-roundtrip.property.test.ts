/**
 * Property 6: Machine profile storage round trip.
 * **Validates: Requirements 2.9, 3.1**
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { getMachine, saveMachine } from '../../src/storage/machines';
import type { Bearing, MachineProfile } from '../../src/types';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

const bearingArb: fc.Arbitrary<Bearing> = fc.record({
  n: fc.integer({ min: 3, max: 30 }),
  dMm: fc.double({ min: 1, max: 30, noNaN: true }),
  DMm: fc.double({ min: 31, max: 200, noNaN: true }),
  phiDeg: fc.double({ min: 1, max: 40, noNaN: true }),
});

const profileArb: fc.Arbitrary<MachineProfile> = fc
  .record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1, maxLength: 30 }),
    type: fc.constantFrom('motor', 'pump', 'fan', 'gearbox', 'other') as fc.Arbitrary<MachineProfile['type']>,
    rpmNominal: fc.integer({ min: 60, max: 20000 }),
    lineHz: fc.constantFrom(50, 60) as fc.Arbitrary<MachineProfile['lineHz']>,
    bearing: fc.option(bearingArb, { nil: undefined }),
    blades: fc.option(fc.integer({ min: 2, max: 20 }), { nil: undefined }),
  })
  .map((r) => {
    const p: MachineProfile = {
      id: r.id,
      name: r.name,
      type: r.type,
      rpmNominal: r.rpmNominal,
      lineHz: r.lineHz,
    };
    if (r.bearing) p.bearing = r.bearing;
    if (r.blades !== undefined) p.blades = r.blades;
    return p;
  });

describe('Property 6: Machine profile storage round trip', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a saved profile (custom bearing or none) is read back equal', () => {
    fc.assert(
      fc.property(profileArb, (profile) => {
        vi.stubGlobal('localStorage', memoryStorage());
        expect(saveMachine(profile)).toBe(true);
        expect(getMachine(profile.id)?.profile).toEqual(profile);
      }),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
