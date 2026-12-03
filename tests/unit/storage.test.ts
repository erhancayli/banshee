import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getJSON, setJSON, remove } from '../../src/storage/storage';
import {
  MACHINES_KEY,
  getBaseline,
  getMachine,
  listMachines,
  saveBaseline,
  saveMachine,
  deleteMachine,
} from '../../src/storage/machines';
import type { Features, MachineProfile } from '../../src/types';

let store: Map<string, string>;

function useMemoryStorage() {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
}

const profile: MachineProfile = {
  id: 'm1',
  name: 'Pump 1',
  type: 'pump',
  rpmNominal: 1450,
  lineHz: 50,
  bearing: { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205' },
};

const features: Features = {
  speedHz: 24.2,
  orders: [{ k: 1, levelDb: -30, promDb: 20 }],
  recordedAt: '2024-01-01T00:00:00.000Z',
};

describe('storage', () => {
  beforeEach(useMemoryStorage);
  afterEach(() => vi.unstubAllGlobals());

  it('survives a throwing localStorage', () => {
    const boom = () => {
      throw new Error('denied');
    };
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom, removeItem: boom });
    expect(getJSON('k', 5)).toBe(5);
    expect(setJSON('k', 1)).toBe(false);
    expect(remove('k')).toBe(false);
    expect(listMachines()).toEqual([]);
  });

  it('returns the default for corrupt JSON', () => {
    store.set('k', '{not json');
    expect(getJSON('k', 'dflt')).toBe('dflt');
    store.set(MACHINES_KEY, '{oops');
    expect(listMachines()).toEqual([]);
  });

  it('round-trips a MachineProfile', () => {
    expect(saveMachine(profile)).toBe(true);
    expect(getMachine('m1')?.profile).toEqual(profile);
  });

  it('deleting a machine removes its baseline', () => {
    saveMachine(profile);
    expect(saveBaseline('m1', features)).toBe(true);
    expect(getBaseline('m1')).toEqual(features);
    expect(deleteMachine('m1')).toBe(true);
    expect(getMachine('m1')).toBeUndefined();
    expect(getBaseline('m1')).toBeUndefined();
    expect(store.get(MACHINES_KEY)).not.toContain('recordedAt');
  });
});
