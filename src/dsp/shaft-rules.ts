/**
 * Shared rule primitives for shaft-fault detectors (tech.md step 11).
 * Everything here compares orders of the SAME recording (ratios / prominences),
 * or with the same ratios in a baseline, so it is invariant to phone gain and
 * ambient noise. Pure functions, no DOM.
 */
import type { OrderFeature } from '../types';

export const STRONG_PROM_DB = 8;
export const STRONG_BELOW_L1_DB = 20;
export const HALF_ORDERS = [0.5, 1.5, 2.5] as const;
export const HIGHER_ORDERS = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** Order feature with order k, or undefined when missing or degenerate (level −200 dB sentinel). */
export function getOrder(orders: OrderFeature[], k: number): OrderFeature | undefined {
  const o = orders.find((x) => x.k === k);
  if (!o || !Number.isFinite(o.levelDb) || o.levelDb <= -199) return undefined;
  return o;
}

/**
 * Ratio change between two orders since the baseline:
 * (L_a − L_b) − (L_ab − L_bb). Positive = order `a` grew relative to order `b`.
 * Undefined when any of the four levels is missing.
 */
export function orderRatioDelta(
  current: OrderFeature[],
  baseline: OrderFeature[],
  a: number,
  b: number,
): number | undefined {
  const ca = getOrder(current, a);
  const cb = getOrder(current, b);
  const ba = getOrder(baseline, a);
  const bb = getOrder(baseline, b);
  if (!ca || !cb || !ba || !bb) return undefined;
  return ca.levelDb - cb.levelDb - (ba.levelDb - bb.levelDb);
}

/** d12 = (L_1 − L_2) − (L_1b − L_2b): how much 1× grew relative to 2× since the baseline. */
export function d12(current: OrderFeature[], baseline: OrderFeature[]): number | undefined {
  return orderRatioDelta(current, baseline, 1, 2);
}

/** "Strong order" k: P_k ≥ 8 dB AND L_k ≥ L_1 − 20 dB (all within one recording). */
export function isStrong(orders: OrderFeature[], k: number): boolean {
  const o = getOrder(orders, k);
  const l1 = getOrder(orders, 1);
  if (!o || !l1) return false;
  return o.promDb >= STRONG_PROM_DB && o.levelDb >= l1.levelDb - STRONG_BELOW_L1_DB;
}

/** Number of strong orders among `ks`. */
export function strongCount(orders: OrderFeature[], ks: readonly number[]): number {
  let n = 0;
  for (const k of ks) if (isStrong(orders, k)) n++;
  return n;
}

/** True when `freqHz` lies within `tolHz` of a mains hum line m·2·lineHz (up to 2 kHz). */
export function nearHumLine(freqHz: number, lineHz: number, tolHz = 2): boolean {
  for (let m = 1; m * 2 * lineHz <= 2000; m++) {
    if (Math.abs(freqHz - m * 2 * lineHz) <= tolHz) return true;
  }
  return false;
}

/** Linear 0…1 ramp from `watchDb` (0) to `alarmDb` (1); used for shaft-finding confidence. */
export function rampConfidence(value: number, watchDb: number, alarmDb: number): number {
  if (alarmDb <= watchDb) return value >= alarmDb ? 1 : 0;
  return Math.min(1, Math.max(0, (value - watchDb) / (alarmDb - watchDb)));
}

/** Order levels of two recordings are comparable only at the same shaft speed: within 3 %. */
export const SPEED_AGREE_TOL = 0.03;
export function speedsAgree(currentHz: number, baselineHz: number): boolean {
  if (!(currentHz > 0) || !(baselineHz > 0)) return false;
  // 1e-9: exactly 3 % must not fail on floating-point noise.
  return Math.abs(currentHz - baselineHz) / baselineHz <= SPEED_AGREE_TOL + 1e-9;
}
