import { describe, it, expect } from 'vitest';
import { mechanicalLooseness as det } from '../../src/detectors/mechanical-looseness';
import type { Analysis, Features, MachineProfile, OrderFeature } from '../../src/types';
import { mkOrders } from '../helpers/orders';

const M: MachineProfile = { id: 'm', name: 'm', type: 'motor', rpmNominal: 1450, lineHz: 50 };

function stub(orders: OrderFeature[], speedHz = 24.17): Analysis {
  return { features: { speedHz, orders, recordedAt: '' }, speedHz } as unknown as Analysis;
}
function base(orders: OrderFeature[]): Features {
  return { speedHz: 24.17, orders, recordedAt: '' };
}

const healthy = mkOrders({ 1: [-30, 30], 2: [-34, 25] });
/** current order spec with 1× and 2× as in the baseline plus strong orders `ks` (P = 12 dB, L = L1 − 10). */
function withStrong(ks: number[], extra: Record<number, [number, number]> = {}) {
  const spec: Record<number, [number, number]> = { 1: [-30, 30], 2: [-34, 25], ...extra };
  for (const k of ks) spec[k] = [-40, 12];
  return mkOrders(spec);
}

describe('mechanical-looseness detector (rule on order features)', () => {
  it('returns null without a baseline', () => {
    expect(det.detect(stub(withStrong([3, 4, 5, 6, 7])), M)).toBeNull();
  });

  it('2 new strong orders: null', () => {
    expect(det.detect(stub(withStrong([3, 4])), M, base(healthy))).toBeNull();
  });

  it('3–4 new strong orders: watch', () => {
    expect(det.detect(stub(withStrong([3, 4, 5])), M, base(healthy))?.severity).toBe('watch');
    expect(det.detect(stub(withStrong([3, 4, 5, 6])), M, base(healthy))?.severity).toBe('watch');
  });

  it('5 or more new strong orders: alarm', () => {
    const f = det.detect(stub(withStrong([3, 4, 5, 6, 7])), M, base(healthy));
    expect(f?.severity).toBe('alarm');
    expect(f?.confidence).toBe(1);
    expect(f?.score).toBe(5);
  });

  it('only counts orders that are new versus the baseline', () => {
    // baseline already has 3,4,5 strong: 3,4,5,6 now = 1 new
    const baseStrong = withStrong([3, 4, 5]);
    expect(det.detect(stub(withStrong([3, 4, 5, 6])), M, base(baseStrong))).toBeNull();
    expect(det.detect(stub(withStrong([3, 4, 5, 6, 7, 8])), M, base(baseStrong))?.severity).toBe('watch'); // 3 new
  });

  it('a strong order must also be within 20 dB of L_1 and have P >= 8 dB', () => {
    const weakLevel = mkOrders({ 1: [-30, 30], 2: [-34, 25], 3: [-50.1, 12], 4: [-50.1, 12], 5: [-50.1, 12] });
    expect(det.detect(stub(weakLevel), M, base(healthy))).toBeNull();
    const weakProm = mkOrders({ 1: [-30, 30], 2: [-34, 25], 3: [-40, 7.9], 4: [-40, 7.9], 5: [-40, 7.9] });
    expect(det.detect(stub(weakProm), M, base(healthy))).toBeNull();
  });

  it('a new half order (strong now, P < 3 dB in the baseline) fires with alarm', () => {
    const f = det.detect(stub(withStrong([], { 0.5: [-38, 15] })), M, base(mkOrders({ 1: [-30, 30], 2: [-34, 25], 0.5: [-70, 2] })));
    expect(f?.severity).toBe('alarm');
    expect(f?.confidence).toBe(1);
    expect(f?.evidence.some((e) => e.label === '0.5×')).toBe(true);
  });

  it('a half order that was already prominent in the baseline is not new', () => {
    const b = mkOrders({ 1: [-30, 30], 2: [-34, 25], 0.5: [-38, 15] });
    expect(det.detect(stub(withStrong([], { 0.5: [-38, 15] })), M, base(b))).toBeNull();
  });

  it('is invariant to an overall gain change', () => {
    const shifted = withStrong([3, 4, 5, 6, 7]).map((o) => ({ ...o, levelDb: o.levelDb + 6 }));
    expect(det.detect(stub(shifted), M, base(healthy))?.severity).toBe('alarm');
  });
});
