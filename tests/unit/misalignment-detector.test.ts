import { describe, it, expect } from 'vitest';
import { misalignment } from '../../src/detectors/misalignment';
import type { Analysis, Features, MachineProfile, OrderFeature } from '../../src/types';
import { mkOrders } from '../helpers/orders';

const M: MachineProfile = { id: 'm', name: 'm', type: 'motor', rpmNominal: 1450, lineHz: 50 };

function stub(orders: OrderFeature[], speedHz = 24.17): Analysis {
  return { features: { speedHz, orders, recordedAt: '' }, speedHz } as unknown as Analysis;
}
function base(orders: OrderFeature[], speedHz = 24.17): Features {
  return { speedHz, orders, recordedAt: '' };
}

const healthy = mkOrders({ 1: [-26, 30], 2: [-30, 30] });

describe('misalignment detector (rule on order features)', () => {
  it('returns null without a baseline', () => {
    expect(misalignment.detect(stub(mkOrders({ 1: [-26, 30], 2: [-16, 30] })), M)).toBeNull();
  });

  it('-d12 below watch_db: null', () => {
    // 2x grew 5 dB relative to 1x
    expect(misalignment.detect(stub(mkOrders({ 1: [-26, 30], 2: [-25, 30] })), M, base(healthy))).toBeNull();
  });

  it('-d12 in [6, 10): watch; >= 10: alarm', () => {
    const w = misalignment.detect(stub(mkOrders({ 1: [-26, 30], 2: [-22, 30] })), M, base(healthy)); // grew 8
    expect(w?.severity).toBe('watch');
    expect(w?.score).toBeCloseTo(8);
    const a = misalignment.detect(stub(mkOrders({ 1: [-26, 30], 2: [-18, 30] })), M, base(healthy)); // grew 12
    expect(a?.severity).toBe('alarm');
    expect(a?.confidence).toBe(1);
  });

  it('needs P_2 >= 10 dB and L_2 >= L_1 - 6 dB', () => {
    expect(misalignment.detect(stub(mkOrders({ 1: [-26, 30], 2: [-18, 9.9] })), M, base(healthy))).toBeNull();
    // 2x grew 8 dB relative to 1x but is still 10 dB below 1x
    const lowHealthy = mkOrders({ 1: [-20, 30], 2: [-38, 30] });
    expect(misalignment.detect(stub(mkOrders({ 1: [-20, 30], 2: [-30, 30] })), M, base(lowHealthy))).toBeNull();
  });

  it('an imbalance pattern (1x grew) is not misalignment', () => {
    expect(misalignment.detect(stub(mkOrders({ 1: [-10, 30], 2: [-30, 30] })), M, base(healthy))).toBeNull();
  });

  it('is invariant to an overall gain change', () => {
    const gained = mkOrders({ 1: [-26 + 6, 30], 2: [-18 + 6, 30] });
    expect(misalignment.detect(stub(gained), M, base(healthy))?.score).toBeCloseTo(12);
  });

  it('mentions the mains hum when 2× is within 2 Hz of a hum line', () => {
    const o = mkOrders({ 1: [-26, 30], 2: [-18, 30] });
    expect(misalignment.detect(stub(o, 49.6), M, base(healthy, 49.6))?.explanation).toContain('mains hum');
    expect(misalignment.detect(stub(o, 24.17), M, base(healthy))?.explanation).not.toContain('mains hum');
  });

  it('mentions blade pass for a 2-blade machine', () => {
    const o = mkOrders({ 1: [-26, 30], 2: [-18, 30] });
    const f = misalignment.detect(stub(o), { ...M, type: 'fan', blades: 2 }, base(healthy));
    expect(f?.explanation).toContain('blade pass');
  });
});
