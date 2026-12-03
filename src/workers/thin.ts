import type { Analysis, Spectrum } from '../types';

/** Wire shape leaving the analysis worker: raw and env spectra are thinned. */
export type ThinnedAnalysis = Omit<Analysis, 'raw' | 'env'> & {
  raw: Spectrum;
  env: Spectrum & { band: [number, number]; kurtosis: number };
};

export const THIN_MAX_POINTS = 8192;
export const THIN_KEEP_BELOW_HZ = 1000;

/** Keeps the maximum bin of each contiguous group of `size` bins in [start, end). */
function groupMax(
  s: Spectrum,
  start: number,
  end: number,
  size: number,
  outF: number[],
  outS: number[],
): void {
  for (let g = start; g < end; g += size) {
    const stop = Math.min(g + size, end);
    let best = g;
    for (let i = g + 1; i < stop; i++) {
      if (s.S[i] > s.S[best]) best = i;
    }
    outF.push(s.f[best]);
    outS.push(s.S[best]);
  }
}

/**
 * Pure spectrum thinning. Every bin up to 1 kHz is kept; above 1 kHz each contiguous group
 * is reduced to its maximum (and the frequency of that maximum). The output never exceeds
 * 8 192 points and its maximum equals the maximum of the input.
 */
export function thinSpectrum(s: Spectrum): Spectrum {
  const n = s.S.length;
  if (n <= THIN_MAX_POINTS) {
    return { f: Float64Array.from(s.f), S: Float64Array.from(s.S), df: s.df };
  }

  let headEnd = 0;
  while (headEnd < n && s.f[headEnd] <= THIN_KEEP_BELOW_HZ) headEnd++;

  const outF: number[] = [];
  const outS: number[] = [];
  const tailBudget = THIN_MAX_POINTS - headEnd;

  if (headEnd < THIN_MAX_POINTS && tailBudget >= 1) {
    for (let i = 0; i < headEnd; i++) {
      outF.push(s.f[i]);
      outS.push(s.S[i]);
    }
    const tailLen = n - headEnd;
    groupMax(s, headEnd, n, Math.max(1, Math.ceil(tailLen / tailBudget)), outF, outS);
  } else {
    // Head alone would exceed the cap: group the whole spectrum instead.
    groupMax(s, 0, n, Math.ceil(n / THIN_MAX_POINTS), outF, outS);
  }

  return { f: Float64Array.from(outF), S: Float64Array.from(outS), df: s.df };
}
