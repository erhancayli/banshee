/**
 * Shaft order features.
 * Pure function — no DOM, no side effects.
 */

import { prom } from './prominence';
import type { Spectrum, OrderFeature } from '../types';

const ORDER_KEYS: number[] = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10];

/**
 * Compute level and prominence for each shaft order harmonic.
 *
 * For each k:
 *   window = k*fr ± max(0.01*k*fr, 1.5*raw.df)
 *   levelDb = 20 * log10(max raw.S[i] in that window)
 *   promDb  = prom(raw.f, raw.S, k*fr)
 *
 * Uses the UNMASKED raw spectrum throughout.
 * Returns a finite -200 dB levelDb (JSON-safe) when no bin falls in the window (degenerate case).
 */
export function shaftOrderFeatures(raw: Spectrum, fr: number): OrderFeature[] {
  const { f, S, df } = raw;
  const result: OrderFeature[] = [];

  for (const k of ORDER_KEYS) {
    const f0 = k * fr;
    const h = Math.max(0.01 * f0, 1.5 * df);
    const lo = f0 - h;
    const hi = f0 + h;

    let peak = -Infinity;
    for (let i = 0; i < f.length; i++) {
      if (f[i] >= lo && f[i] <= hi && !isNaN(S[i])) {
        if (S[i] > peak) peak = S[i];
      }
    }

    const levelDb = peak > 0 ? 20 * Math.log10(peak) : -200;
    const promDb = prom(f, S, f0);

    result.push({ k, levelDb, promDb });
  }

  return result;
}
