/**
 * Audio quality gates.
 * Pure function — no DOM, no side effects, never throws.
 * Callers decide how to surface quality failures.
 */

/**
 * Measure signal quality from a raw mono sample buffer.
 *
 * @param x  Mono samples (Float32Array or Float64Array both work via indexing)
 * @param fs Sample rate in Hz
 * @returns
 *   durationS — recording length in seconds
 *   clipped   — true when > 0.1 % of samples have |x[i]| ≥ 0.999
 *   rmsDbfs   — 20·log10(rms); −Infinity when signal is silent
 */
export function qualityGates(
  x: Float32Array | Float64Array,
  fs: number
): { durationS: number; clipped: boolean; rmsDbfs: number } {
  const n = x.length;
  const durationS = n / fs;

  let clippedCount = 0;
  let sumSq = 0;

  for (let i = 0; i < n; i++) {
    const v = x[i];
    sumSq += v * v;
    if (Math.abs(v) >= 0.999) clippedCount++;
  }

  const clipped = n > 0 && clippedCount / n > 0.001;
  const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
  const rmsDbfs = rms > 0 ? 20 * Math.log10(rms) : -Infinity;

  return { durationS, clipped, rmsDbfs };
}
