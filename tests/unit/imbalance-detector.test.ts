import { describe, it, expect } from 'vitest';
import { imbalance } from '../../src/detectors/imbalance';
import type { Analysis, Features, MachineProfile, OrderFeature } from '../../src/types';
import { mkOrders } from '../helpers/orders';

const M: MachineProfile = { id: 'm', name: 'm', type: 'motor', rpmNominal: 1450, lineHz: 50 };

function stub(orders: OrderFeature[], speedHz = 24.17): Analysis {
  return {
    features: { speedHz, orders, recordedAt: '' },
    speedHz,
  } as unknown as Analysis;
}
function base(orders: OrderFeature[], speedHz = 24.17): Features {
  return { speedHz, orders, recordedAt: '' };
}

const healthy = mkOrders({ 1: [-30, 30], 2: [-34, 30] });

describe('imbalance detector (rule on order features)', () => {
  it('returns null without a baseline', () => {
    expect(imbalance.detect(stub(mkOrders({ 1: [-10, 30], 2: [-34, 30] })), M)).toBeNull();
  });

  it('d12 below watch_db: null', () => {
    expect(imbalance.detect(stub(mkOrders({ 1: [-25, 30], 2: [-34, 30] })), M, base(healthy))).toBeNull(); // d12 = 5
  });

  it('d12 in [6, 10): watch; d12 >= 10: alarm', () => {
    const w = imbalance.detect(stub(mkOrders({ 1: [-22, 30], 2: [-34, 30] })), M, base(healthy)); // d12 = 8
    expect(w?.severity).toBe('watch');
    expect(w?.score).toBeCloseTo(8);
    const a = imbalance.detect(stub(mkOrders({ 1: [-18, 30], 2: [-34, 30] })), M, base(healthy)); // d12 = 12
    expect(a?.severity).toBe('alarm');
    expect(a?.confidence).toBe(1);
  });

  it('needs P_1 >= 10 dB', () => {
    expect(imbalance.detect(stub(mkOrders({ 1: [-18, 9.9], 2: [-34, 30] })), M, base(healthy))).toBeNull();
  });

  it('is invariant to an overall gain change (all levels together)', () => {
    const gained = mkOrders({ 1: [-18 + 6, 30], 2: [-34 + 6, 30] });
    const f = imbalance.detect(stub(gained), M, base(healthy));
    expect(f?.score).toBeCloseTo(12);
  });

  it('warns that d12 is unreliable when 2× sits on the mains hum', () => {
    const o = mkOrders({ 1: [-18, 30], 2: [-34, 30] });
    const hum = imbalance.detect(stub(o, 49.6), M, base(healthy, 49.6)); // 2× = 99.2 Hz
    expect(hum?.explanation).toContain('mains hum');
    const clear = imbalance.detect(stub(o, 24.17), M, base(healthy));
    expect(clear?.explanation).not.toContain('mains hum');
  });
});
