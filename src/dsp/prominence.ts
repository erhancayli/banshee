/**
 * Peak prominence and search-score functions.
 * Pure functions — no DOM, no side effects.
 * NaN-aware: bins set to NaN (by hum masking) are skipped.
 */

/**
 * Compute the median of an array of numbers, ignoring NaN values.
 * Returns NaN if all values are NaN or the array is empty.
 */
function nanMedian(values: number[]): number {
  const valid = values.filter((v) => !isNaN(v));
  if (valid.length === 0) return NaN;
  valid.sort((a, b) => a - b);
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) {
    return valid[mid];
  }
  return (valid[mid - 1] + valid[mid]) / 2;
}

/**
 * Peak prominence in dB (NaN-aware).
 *
 * h = max(0.01 * f0, 1.5 * df)
 * Peak window:   f[k] ∈ [f0 − h, f0 + h]         → peak = NaN-aware max
 * Context window: f[k] ∈ [0.75·f0, 1.25·f0]
 *                 AND f[k] ∉ [f0 − h, f0 + h]      → floor = NaN-aware median
 *
 * Returns −99 if either window is empty or all-NaN, or if floor ≤ 0.
 */
export function prom(f: Float64Array, S: Float64Array, f0: number): number {
  const df = f[1] - f[0];
  const h = Math.max(0.01 * f0, 1.5 * df);

  const peakLo = f0 - h;
  const peakHi = f0 + h;
  const ctxLo = 0.75 * f0;
  const ctxHi = 1.25 * f0;

  let peak = -Infinity;
  let peakHasValue = false;
  const ctxValues: number[] = [];

  for (let k = 0; k < f.length; k++) {
    const fk = f[k];
    const sk = S[k];

    if (fk >= peakLo && fk <= peakHi) {
      // Peak window
      if (!isNaN(sk)) {
        if (sk > peak) peak = sk;
        peakHasValue = true;
      }
    } else if (fk >= ctxLo && fk <= ctxHi) {
      // Context window (excludes peak window)
      ctxValues.push(sk); // may be NaN; nanMedian will filter
    }
  }

  if (!peakHasValue) return -99;

  const floor = nanMedian(ctxValues);
  if (isNaN(floor) || floor <= 0) return -99;

  return 20 * Math.log10(peak / floor);
}

/**
 * Robust frequency-domain score at a candidate frequency fp (±3 % tolerance).
 *
 * f* = argmax S within [0.97·fp, 1.03·fp]  (NaN-aware)
 * score = (prom(f*) + max(prom(2·f*), prom(3·f*))) / 2
 */
export function searchScore(
  f: Float64Array,
  S: Float64Array,
  fp: number
): { score: number; fStar: number } {
  const lo = 0.97 * fp;
  const hi = 1.03 * fp;

  let best = -Infinity;
  let bestF = fp; // fallback
  let found = false;

  for (let k = 0; k < f.length; k++) {
    const fk = f[k];
    if (fk < lo || fk > hi) continue;
    const sk = S[k];
    if (isNaN(sk)) continue;
    if (sk > best) {
      best = sk;
      bestF = fk;
      found = true;
    }
  }

  if (!found) {
    // No non-NaN bin in the search window — return degenerate result
    return { score: -99, fStar: fp };
  }

  const fStar = bestF;
  const p1 = prom(f, S, fStar);
  const p2 = prom(f, S, 2 * fStar);
  const p3 = prom(f, S, 3 * fStar);
  const score = (p1 + Math.max(p2, p3)) / 2;

  return { score, fStar };
}
