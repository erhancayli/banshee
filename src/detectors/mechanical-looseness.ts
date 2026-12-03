/**
 * src/detectors/mechanical-looseness.ts
 * Detector for grimoire page `mechanical-looseness`.
 *
 * strong(k) := P_k >= 8 dB AND L_k >= L_1 − 20 dB.
 * Fires if (strong count over k = 2..10) − (same count in the baseline) >= 3,
 * OR a half order h in {0.5, 1.5, 2.5} is strong now while P_h < 3 dB in the baseline.
 * Severity: watch for 3–4 new strong orders, alarm for 5 or more or for a new half order.
 * Needs a baseline: returns null without one.
 * Ranking against imbalance/misalignment ("also possible") is done by rankFindings.
 */
import type { Analysis, Detector, Evidence, Features, Finding, MachineProfile, OrderFeature } from '../types';
import { HALF_ORDERS, HIGHER_ORDERS, getOrder, isStrong, rampConfidence, speedsAgree, strongCount } from '../dsp/shaft-rules';

const MIN_NEW_ORDERS = 3;
const ALARM_NEW_ORDERS = 5;
const BASELINE_QUIET_HALF_ORDER_DB = 3;

function baselineProm(orders: OrderFeature[], k: number): number | undefined {
  return orders.find((o) => o.k === k)?.promDb;
}

export const mechanicalLooseness: Detector = {
  id: 'mechanical-looseness',
  family: 'shaft',
  detect(a: Analysis, _m: MachineProfile, baseline?: Features): Finding | null {
    if (!baseline) return null;
    if (!speedsAgree(a.speedHz, baseline.speedHz)) return null;
    const cur = a.features.orders;
    const base = baseline.orders;
    if (!getOrder(cur, 1) || !getOrder(base, 1)) return null;

    const newOrders = strongCount(cur, HIGHER_ORDERS) - strongCount(base, HIGHER_ORDERS);
    const newHalf = HALF_ORDERS.filter((h) => {
      const pb = baselineProm(base, h);
      return isStrong(cur, h) && pb !== undefined && pb < BASELINE_QUIET_HALF_ORDER_DB;
    });
    if (newOrders < MIN_NEW_ORDERS && newHalf.length === 0) return null;
    // The ramp starts one order below the threshold: firing with exactly MIN_NEW_ORDERS (3) is a watch
    // with low but non-zero confidence, never 0 %.
    const confidence = newHalf.length > 0 ? 1 : rampConfidence(newOrders, MIN_NEW_ORDERS - 1, ALARM_NEW_ORDERS);
    if (!(confidence > 0)) return null; // never report a finding with confidence 0

    const alarm = newHalf.length > 0 || newOrders >= ALARM_NEW_ORDERS;
    const fr = a.speedHz;

    const evidence: Evidence[] = [];
    for (const k of [...newHalf, ...HIGHER_ORDERS]) {
      if (!isStrong(cur, k)) continue;
      const o = getOrder(cur, k)!;
      const pb = baselineProm(base, k);
      evidence.push({
        label: `${k}×`,
        freqHz: k * fr,
        promDb: o.promDb,
        ...(pb !== undefined ? { deltaDb: o.promDb - pb } : {}),
      });
    }
    evidence.sort((x, y) => x.freqHz - y.freqHz);

    const parts: string[] = [];
    if (newOrders > 0) parts.push(`${newOrders} more harmonics of the running speed than in the healthy fingerprint`);
    if (newHalf.length > 0) parts.push(`new half-order peaks at ${newHalf.map((h) => `${h}×`).join(', ')}`);

    return {
      faultId: 'mechanical-looseness',
      name: 'Mechanical looseness',
      family: 'shaft',
      score: Math.max(newOrders, 0),
      threshold: MIN_NEW_ORDERS,
      confidence,
      severity: alarm ? 'alarm' : 'watch',
      evidence,
      explanation:
        `A comb of peaks at multiples of the running speed has appeared: ${parts.join(' and ')}. ` +
        'Parts that hit and separate once per revolution (loose bolts, a cracked base, a bearing loose in its housing) ' +
        'create many harmonics. Late-stage bearing damage can also raise many harmonics, so check the bearings too.',
      action:
        'Stop safely; check and torque all hold-down and housing bolts. ' +
        'Inspect the base/frame and grout for cracks. ' +
        'Check the bearing fits (housing and shaft) at the next stop, then re-record and save a new healthy fingerprint. ' +
        'On a critical machine, have a specialist confirm the diagnosis.',
    };
  },
};
