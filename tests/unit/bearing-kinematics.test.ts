/**
 * Unit test for src/dsp/kinematics.ts
 * Validates: Requirements 6.4
 */
import { describe, it, expect } from 'vitest';
import { bearingKinematics } from '../../src/dsp/kinematics';
import type { Bearing } from '../../src/types';

describe('bearingKinematics (6205 preset at 1450 rpm)', () => {
  const bearing: Bearing = { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0 };
  const k = bearingKinematics(bearing, 1450 / 60);

  it('BPFO ≈ 86.63 Hz', () => {
    expect(Math.abs(k.BPFO - 86.63)).toBeLessThan(0.01);
  });
  it('BPFI ≈ 130.87 Hz', () => {
    expect(Math.abs(k.BPFI - 130.87)).toBeLessThan(0.01);
  });
  it('BSF ≈ 56.95 Hz', () => {
    expect(Math.abs(k.BSF - 56.95)).toBeLessThan(0.01);
  });
  it('FTF ≈ 9.63 Hz', () => {
    expect(Math.abs(k.FTF - 9.63)).toBeLessThan(0.01);
  });
});
