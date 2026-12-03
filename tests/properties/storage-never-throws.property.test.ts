/**
 * Property 7: Storage never throws.
 * **Validates: Requirements 3.2, 3.4**
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fc from 'fast-check';
import { getJSON, setJSON, remove } from '../../src/storage/storage';
import { listMachines, saveMachine, deleteMachine } from '../../src/storage/machines';
import { getEngineerMode, setEngineerMode } from '../../src/storage/settings';

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);

const throwing = () => {
  throw new Error('storage unavailable');
};

type Op =
  | { t: 'get'; key: string }
  | { t: 'set'; key: string; value: unknown }
  | { t: 'remove'; key: string };

const opArb: fc.Arbitrary<Op> = fc.oneof(
  fc.record({ t: fc.constant('get' as const), key: fc.string() }),
  fc.record({ t: fc.constant('set' as const), key: fc.string(), value: fc.jsonValue() }),
  fc.record({ t: fc.constant('remove' as const), key: fc.string() }),
);

describe('Property 7: Storage never throws', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: throwing, setItem: throwing, removeItem: throwing });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('any get/set/remove sequence returns defaults or false without throwing', () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 20 }), fc.jsonValue(), (ops, dflt) => {
        for (const op of ops) {
          if (op.t === 'get') expect(getJSON(op.key, dflt)).toEqual(dflt);
          else if (op.t === 'set') expect(setJSON(op.key, op.value)).toBe(false);
          else expect(remove(op.key)).toBe(false);
        }
        expect(listMachines()).toEqual([]);
        expect(deleteMachine('x')).toBe(false);
        expect(getEngineerMode()).toBe(false);
        expect(setEngineerMode(true)).toBe(false);
        expect(saveMachine({ id: 'a', name: 'a', type: 'fan', rpmNominal: 1000, lineHz: 50 })).toBe(false);
      }),
      { numRuns: RUNS, seed: 42 },
    );
  });
});
