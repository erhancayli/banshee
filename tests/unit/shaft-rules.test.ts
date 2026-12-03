import { describe, it, expect } from 'vitest';
import type { Finding } from '../../src/types';
import { mkOrders } from '../helpers/orders';
import { d12, getOrder, isStrong, nearHumLine, orderRatioDelta, rampConfidence, strongCount } from '../../src/dsp/shaft-rules';
import { rankFindings } from '../../src/detectors/rank';

describe('shaft-rules', () => {
  it('d12 compares L1−L2 with the baseline and is gain invariant', () => {
    const base = mkOrders({ 1: [-30, 30], 2: [-34, 30] });
    const cur = mkOrders({ 1: [-18, 30], 2: [-34, 30] });
    expect(d12(cur, base)).toBeCloseTo(12);
    // all levels +6 dB (phone moved closer): ratio unchanged
    expect(d12(mkOrders({ 1: [-24, 30], 2: [-28, 30] }), base)).toBeCloseTo(0);
  });

  it('orderRatioDelta is undefined when a level is missing (−200 dB sentinel)', () => {
    const base = mkOrders({ 1: [-30, 30], 2: [-200, 0] });
    const cur = mkOrders({ 1: [-30, 30], 2: [-34, 30] });
    expect(getOrder(base, 2)).toBeUndefined();
    expect(orderRatioDelta(cur, base, 1, 2)).toBeUndefined();
  });

  it('isStrong needs P_k >= 8 dB and L_k >= L_1 - 20 dB', () => {
    const o = mkOrders({ 1: [-20, 30], 3: [-40, 8], 4: [-40.1, 8], 5: [-30, 7.9] });
    expect(isStrong(o, 3)).toBe(true);
    expect(isStrong(o, 4)).toBe(false);
    expect(isStrong(o, 5)).toBe(false);
    expect(strongCount(o, [3, 4, 5])).toBe(1);
  });

  it('nearHumLine detects 2x on a hum line within 2 Hz, on any hum multiple', () => {
    expect(nearHumLine(99.4, 50)).toBe(true);
    expect(nearHumLine(96.67, 50)).toBe(false);
    expect(nearHumLine(200.5, 50)).toBe(true);
    expect(nearHumLine(120.5, 60)).toBe(true);
  });

  it('rampConfidence goes 0 at watch to 1 at alarm', () => {
    expect(rampConfidence(6, 6, 10)).toBe(0);
    expect(rampConfidence(8, 6, 10)).toBeCloseTo(0.5);
    expect(rampConfidence(14, 6, 10)).toBe(1);
  });
});

function finding(faultId: string, severity: 'watch' | 'alarm', confidence: number): Finding {
  return {
    faultId, name: faultId, family: 'shaft', score: confidence * 10, threshold: 6, confidence,
    severity, evidence: [], explanation: '', action: '',
  };
}

describe('rankFindings', () => {
  it('looseness first; imbalance and misalignment become "also possible" and come last', () => {
    const ranked = rankFindings([
      finding('imbalance', 'alarm', 1),
      finding('mechanical-looseness', 'watch', 0.2),
      finding('misalignment', 'alarm', 0.9),
      finding('bearing-outer-race', 'watch', 0.1),
    ]);
    expect(ranked.map((f) => f.faultId)).toEqual([
      'mechanical-looseness', 'bearing-outer-race', 'imbalance', 'misalignment',
    ]);
    expect(ranked[0].alsoPossible).toBeUndefined();
    expect(ranked[2].alsoPossible).toBe(true);
    expect(ranked[3].alsoPossible).toBe(true);
  });

  it('without looseness: severity, then confidence', () => {
    const ranked = rankFindings([
      finding('imbalance', 'watch', 0.9),
      finding('misalignment', 'alarm', 0.1),
    ]);
    expect(ranked.map((f) => f.faultId)).toEqual(['misalignment', 'imbalance']);
    expect(ranked[0].alsoPossible).toBeUndefined();
  });
});
