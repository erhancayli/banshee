import { describe, it, expect } from 'vitest';
import { thinSpectrum, THIN_MAX_POINTS } from '../../src/workers/thin';
import type { Spectrum } from '../../src/types';

function make(n: number, df: number, fill: (i: number) => number): Spectrum {
  const f = new Float64Array(n);
  const S = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    f[i] = i * df;
    S[i] = fill(i);
  }
  return { f, S, df };
}

function maxOf(a: Float64Array): number {
  let m = -Infinity;
  for (const v of a) if (v > m) m = v;
  return m;
}

describe('thinSpectrum', () => {
  it('keeps a maximum just below 1 kHz with its frequency', () => {
    const df = 0.75;
    const idx = Math.floor(999 / df);
    const s = make(20000, df, (i) => (i === idx ? 5 : 0.1));
    const t = thinSpectrum(s);
    expect(maxOf(t.S)).toBe(5);
    expect(t.f[t.S.indexOf(5)]).toBe(s.f[idx]);
    expect(t.S.length).toBeLessThanOrEqual(THIN_MAX_POINTS);
  });

  it('keeps a maximum just above 1 kHz with its frequency', () => {
    const df = 0.75;
    const idx = Math.floor(1000 / df) + 2;
    expect(idx * df).toBeGreaterThan(1000);
    const s = make(20000, df, (i) => (i === idx ? 7 : 0.1));
    const t = thinSpectrum(s);
    expect(maxOf(t.S)).toBe(7);
    expect(t.f[t.S.indexOf(7)]).toBe(s.f[idx]);
  });

  it('keeps every bin up to 1 kHz', () => {
    const s = make(20000, 0.75, (i) => i + 1);
    const t = thinSpectrum(s);
    const head = Math.floor(1000 / 0.75) + 1;
    for (let i = 0; i < head; i++) {
      expect(t.f[i]).toBe(s.f[i]);
      expect(t.S[i]).toBe(s.S[i]);
    }
  });

  it('caps a 48 kHz spectrum of ~31 500 bins at 8 192 points', () => {
    const s = make(31500, 48000 / 65536, (i) => Math.abs(Math.sin(i)));
    const t = thinSpectrum(s);
    expect(t.S.length).toBeLessThanOrEqual(THIN_MAX_POINTS);
    expect(t.f.length).toBe(t.S.length);
    expect(maxOf(t.S)).toBe(maxOf(s.S));
  });

  it('returns small spectra unchanged', () => {
    const s = make(100, 1, (i) => i);
    const t = thinSpectrum(s);
    expect(Array.from(t.S)).toEqual(Array.from(s.S));
  });
});
