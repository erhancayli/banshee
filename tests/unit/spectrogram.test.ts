import { describe, expect, it } from 'vitest';
import {
  SPEC_REF_FLOOR,
  SPEC_REF_HALF_LIFE_S,
  brightness,
  columnBins,
  dbToMagnitude,
  mistColor,
  updateReference,
} from '../../src/components/Spectrogram';

describe('brightness', () => {
  it('is 1 at the reference and 0 at or below the range floor', () => {
    expect(brightness(0.5, 0.5)).toBe(1);
    expect(brightness(0.5e-3, 0.5, 60)).toBeCloseTo(0, 12);
    expect(brightness(1e-9, 0.5, 60)).toBe(0);
  });

  it('is halfway at half the dB range below the reference', () => {
    expect(brightness(0.01, 1, 80)).toBeCloseTo(0.5, 12);
  });

  it('returns 0 for zero, negative and non-finite magnitudes', () => {
    for (const m of [0, -1, NaN, Infinity, -Infinity]) expect(brightness(m, 1)).toBe(0);
  });

  it('stays in [0, 1] for a louder bin or an invalid reference', () => {
    expect(brightness(10, 1)).toBe(1);
    expect(brightness(1, 0)).toBe(1);
    expect(brightness(1, NaN)).toBe(1);
  });
});

describe('updateReference', () => {
  it('jumps up to a louder frame immediately', () => {
    expect(updateReference(0.1, 0.8, 0.016)).toBe(0.8);
  });

  it('halves after one half-life of quiet frames', () => {
    expect(updateReference(0.8, 0, SPEC_REF_HALF_LIFE_S)).toBeCloseTo(0.4, 12);
  });

  it('never drops below the floor', () => {
    expect(updateReference(0, 0, 100)).toBe(SPEC_REF_FLOOR);
    expect(updateReference(NaN, NaN, NaN)).toBe(SPEC_REF_FLOOR);
  });
});

describe('columnBins', () => {
  it('maps columns to increasing bin ranges inside the analyser', () => {
    const fs = 48000;
    const cols = columnBins(360, fs, 4096);
    expect(cols.length).toBe(720);
    let prevLo = -1;
    for (let x = 0; x < 360; x++) {
      const lo = cols[2 * x];
      const hi = cols[2 * x + 1];
      expect(lo).toBeGreaterThanOrEqual(prevLo);
      expect(hi).toBeGreaterThanOrEqual(lo);
      expect(hi).toBeLessThan(2048);
      prevLo = lo;
    }
    // First column near 20 Hz (bin ≈ 1.7), last column near 20 kHz (bin ≈ 1707).
    expect(cols[0]).toBe(2);
    expect(cols[719]).toBeGreaterThan(1650);
    expect(cols[719]).toBeLessThanOrEqual(1707);
  });
});

describe('helpers', () => {
  it('dbToMagnitude handles -Infinity', () => {
    expect(dbToMagnitude(-Infinity)).toBe(0);
    expect(dbToMagnitude(0)).toBe(1);
    expect(dbToMagnitude(-20)).toBeCloseTo(0.1, 12);
  });

  it('mistColor goes from night to bone through mint', () => {
    expect(mistColor(0)).toEqual([0x0b, 0x10, 0x16]);
    expect(mistColor(0.75)).toEqual([0x6f, 0xe3, 0xc8]);
    expect(mistColor(1)).toEqual([0xec, 0xe6, 0xd8]);
    expect(mistColor(NaN)).toEqual([0x0b, 0x10, 0x16]);
  });
});
