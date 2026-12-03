import { describe, it, expect } from 'vitest';
import { rotorCombSearch } from '../../src/dsp/rotor-comb';
import type { Spectrum } from '../../src/types';

function spectrum(peaks: Record<number, number>, df = 0.5, n = 4096): Spectrum {
  const f = new Float64Array(n).map((_, i) => i * df);
  const S = new Float64Array(n).fill(1);
  for (const [fk, amp] of Object.entries(peaks)) S[Math.round(Number(fk) / df)] = amp;
  return { f, S, df };
}

describe('rotorCombSearch', () => {
  it('finds a 6-harmonic comb at g = 10 Hz and fires', () => {
    const peaks: Record<number, number> = {};
    for (let k = 1; k <= 6; k++) peaks[10 * k] = 100;
    const r = rotorCombSearch(spectrum(peaks), 20)!;
    expect(r.g).toBeGreaterThan(9.8);
    expect(r.g).toBeLessThan(10.2);
    expect(r.fires).toBe(true);
    expect(r.comb).toBeGreaterThan(80);
  });
  it('does not fire on a flat spectrum', () => {
    expect(rotorCombSearch(spectrum({}), 20)!.fires).toBe(false);
  });
  it('rejects an even-only comb (odd harmonics missing)', () => {
    const peaks: Record<number, number> = {};
    for (const k of [2, 4, 6]) peaks[10 * k] = 1000;
    expect(rotorCombSearch(spectrum(peaks), 20)!.fires).toBe(false);
  });
  it('returns null for an empty spectrum', () => {
    expect(rotorCombSearch({ f: new Float64Array(0), S: new Float64Array(0), df: 0 }, 20)).toBeNull();
  });
});
