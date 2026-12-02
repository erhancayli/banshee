import { describe, it, expect } from 'vitest';
import { nextPow2 } from '../../src/dsp/fft';
import { welch } from '../../src/dsp/welch';

describe('welch segment length at fs = 48000', () => {
  const fs = 48000;
  const nper = 65536;

  it('nextPow2(round(fs)) is 65536', () => {
    expect(nextPow2(Math.round(fs))).toBe(nper);
  });

  it('10 s signal yields df ≈ 0.7324 Hz and nper/2+1 bins', () => {
    const x = new Float64Array(fs * 10);
    for (let i = 0; i < x.length; i++) x[i] = Math.sin((2 * Math.PI * 1000 * i) / fs);
    const sp = welch(x, fs);
    expect(Math.abs(sp.df - 0.7324)).toBeLessThan(0.001);
    expect(sp.df).toBeCloseTo(fs / nper, 12);
    expect(sp.f.length).toBe(nper / 2 + 1);
    expect(sp.S.length).toBe(nper / 2 + 1);
    expect(sp.f[1] - sp.f[0]).toBeCloseTo(sp.df, 12);
  });
});
