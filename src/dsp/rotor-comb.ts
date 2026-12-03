/**
 * src/dsp/rotor-comb.ts
 * Once-per-revolution comb on the envelope spectrum (grimoire page `rotor-blade-defect`).
 *
 * comb(g) = sum_{k=1..6} max(prom_env(k*g) - 6, 0), searched for g in [0.3*fr, 1.15*fr]
 * with step df/4. The rule fires when comb(g*) >= 80, at least 5 of the 6 harmonics have
 * prom_env >= 10 dB and the odd harmonics 1, 3 and 5 all have prom_env >= 10 dB.
 * Pure function: no DOM.
 */
import type { RotorComb, Spectrum } from '../types';
import { prom } from './prominence';

export const COMB_HARMONICS = 6;
export const COMB_MIN = 80;
export const HARMONIC_MIN_DB = 10;
export const MIN_HARMONICS = 5;
export const SEARCH_LO = 0.3;
export const SEARCH_HI = 1.15;
export const ODD_ALARM_DB = 20;

export interface RotorCombResult extends RotorComb {
  /** prom_env(k*g*) for k = 1..6. */
  proms: number[];
  /** Mean of prom_env at k = 1, 3, 5. */
  meanOddProm: number;
}

/** Number of bins needed so every prom() context window (up to 1.25 * 6 * g) is covered. */
function usableBins(f: Float64Array, fMax: number): number {
  const df = f[1] - f[0];
  return Math.min(f.length, Math.ceil(fMax / df) + 4);
}

/** Half-width of the band around a baseline's g that is left out of the search (0.85 .. 1.15 x g_b). */
export const EXCLUDE_FRACTION = 0.15;

/**
 * @param exclude optional [lo, hi] in Hz: g values inside it are skipped (the machine's own
 *   once-per-revolution pattern from a baseline). Returns null when nothing is left to search.
 */
export function rotorCombSearch(
  env: Spectrum,
  frNominalHz: number,
  exclude?: readonly [number, number],
): RotorCombResult | null {
  if (env.f.length < 4 || !(frNominalHz > 0)) return null;
  const { df } = env;
  // Truncating the spectrum keeps prom() cheap and does not change its result.
  const n = usableBins(env.f, 1.3 * COMB_HARMONICS * SEARCH_HI * frNominalHz);
  const f = env.f.subarray(0, n);
  const S = env.S.subarray(0, n);
  const step = df / 4;
  const lo = SEARCH_LO * frNominalHz;
  const hi = SEARCH_HI * frNominalHz;
  let bestComb = -Infinity;
  let bestG = lo;
  for (let g = lo; g <= hi; g += step) {
    if (exclude && g >= exclude[0] && g <= exclude[1]) continue;
    let comb = 0;
    for (let k = 1; k <= COMB_HARMONICS; k++) comb += Math.max(prom(f, S, k * g) - 6, 0);
    if (comb > bestComb) {
      bestComb = comb;
      bestG = g;
    }
  }
  if (bestComb === -Infinity) return null;
  const proms: number[] = [];
  for (let k = 1; k <= COMB_HARMONICS; k++) proms.push(prom(f, S, k * bestG));
  const strongCount = proms.filter((p) => p >= HARMONIC_MIN_DB).length;
  const oddOk = [1, 3, 5].every((k) => proms[k - 1] >= HARMONIC_MIN_DB);
  const fires = bestComb >= COMB_MIN && strongCount >= MIN_HARMONICS && oddOk;
  const meanOddProm = ((proms[0] ?? 0) + (proms[2] ?? 0) + (proms[4] ?? 0)) / 3;
  return { g: bestG, comb: bestComb, fires, proms, meanOddProm };
}
