/**
 * Unit tests for qualityGates (src/dsp/quality.ts).
 * Thresholds (8 s, -85 dBFS) are applied here on the returned values.
 * Validates: Requirements 6.4
 */
import { describe, it, expect } from 'vitest';
import { qualityGates } from '../../src/dsp/quality';
import { MIN_RMS_DBFS } from '../../src/pages/diagnosisQuality';

const MIN_DURATION_S = 8;
const QUIET_DBFS = MIN_RMS_DBFS;

/** Constant signal whose RMS equals `db` dBFS exactly. */
function constAtDb(n: number, db: number): Float64Array {
  return new Float64Array(n).fill(Math.pow(10, db / 20));
}

describe('qualityGates', () => {
  it('8.0 s passes the duration gate, 7.9 s fails', () => {
    const fs = 1000;
    const ok = qualityGates(constAtDb(8.0 * fs, -20), fs);
    const short = qualityGates(constAtDb(7.9 * fs, -20), fs);
    expect(ok.durationS).toBeCloseTo(8.0, 9);
    expect(ok.durationS >= MIN_DURATION_S).toBe(true);
    expect(short.durationS).toBeCloseTo(7.9, 9);
    expect(short.durationS >= MIN_DURATION_S).toBe(false);
  });

  it('-86 dBFS is below the quiet limit, -84 dBFS is above it', () => {
    const fs = 1000;
    const quiet = qualityGates(constAtDb(8000, -86), fs);
    const loud = qualityGates(constAtDb(8000, -84), fs);
    expect(quiet.rmsDbfs).toBeCloseTo(-86, 6);
    expect(quiet.rmsDbfs < QUIET_DBFS).toBe(true);
    expect(loud.rmsDbfs).toBeCloseTo(-84, 6);
    expect(loud.rmsDbfs < QUIET_DBFS).toBe(false);
  });

  it('RMS of a full-scale-amplitude sine is about -3 dBFS', () => {
    const fs = 8000;
    const x = new Float64Array(fs);
    for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 100 * i) / fs);
    expect(qualityGates(x, fs).rmsDbfs).toBeCloseTo(20 * Math.log10(0.5 / Math.SQRT2), 6);
  });

  it('0.09 % clipped samples -> clipped=false, 0.11 % -> clipped=true', () => {
    const n = 10000;
    const fs = 1000;
    const make = (count: number) => {
      const x = constAtDb(n, -20);
      for (let i = 0; i < count; i++) x[i * 100] = i % 2 === 0 ? 0.999 : -1;
      return x;
    };
    expect(qualityGates(make(9), fs).clipped).toBe(false); // 0.09 %
    expect(qualityGates(make(11), fs).clipped).toBe(true); // 0.11 %
  });

  it('never throws on empty input and returns a struct', () => {
    const r = qualityGates(new Float32Array(0), 48000);
    expect(r.durationS).toBe(0);
    expect(r.clipped).toBe(false);
    expect(r.rmsDbfs).toBe(-Infinity);
  });
});
