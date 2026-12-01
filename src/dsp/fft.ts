/**
 * src/dsp/fft.ts
 * Pure iterative Cooley-Tukey radix-2 DIT FFT, IFFT, and helpers.
 * No DOM, no network, no side effects.
 */

/** Returns the smallest power of two >= n. */
export function nextPow2(n: number): number {
  if (n <= 1) return 1;
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * Iterative radix-2 DIT FFT.
 * Input is zero-padded to nextPow2(x.length).
 * Returns { re, im } of length N = nextPow2(x.length).
 *
 * Parseval: Σ|X[k]|² / N = Σx[n]²  (relative error < 1e-6)
 */
export function fft(x: Float64Array): { re: Float64Array; im: Float64Array } {
  const N = nextPow2(x.length);
  const re = new Float64Array(N);
  const im = new Float64Array(N);

  // Copy input (zero-padding handled by Float64Array initialisation to 0)
  for (let i = 0; i < x.length; i++) re[i] = x[i];

  // Bit-reversal permutation
  const bits = Math.log2(N);
  for (let i = 0; i < N; i++) {
    const j = reverseBits(i, bits);
    if (j > i) {
      let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
      tmp = im[i]; im[i] = im[j]; im[j] = tmp;
    }
  }

  // Butterfly passes
  for (let s = 1; s <= bits; s++) {
    const m = 1 << s;         // 2^s
    const half = m >> 1;      // m/2
    const wRe = Math.cos((2 * Math.PI) / m);
    const wIm = -Math.sin((2 * Math.PI) / m);  // exp(-2πi/m)

    for (let k = 0; k < N; k += m) {
      let twRe = 1.0;
      let twIm = 0.0;

      for (let j = 0; j < half; j++) {
        const uRe = re[k + j];
        const uIm = im[k + j];
        const tRe = twRe * re[k + j + half] - twIm * im[k + j + half];
        const tIm = twRe * im[k + j + half] + twIm * re[k + j + half];

        re[k + j]        = uRe + tRe;
        im[k + j]        = uIm + tIm;
        re[k + j + half] = uRe - tRe;
        im[k + j + half] = uIm - tIm;

        // Advance twiddle factor: tw *= (wRe + i·wIm)
        const nextTwRe = twRe * wRe - twIm * wIm;
        const nextTwIm = twRe * wIm + twIm * wRe;
        twRe = nextTwRe;
        twIm = nextTwIm;
      }
    }
  }

  return { re, im };
}

/**
 * IFFT via conjugate trick.
 * Returns the real part of the inverse DFT (length N = re.length).
 *
 * Round-trip guarantee: max|ifft(fft(x)) - x| < 1e-9
 */
export function ifft(re: Float64Array, im: Float64Array): Float64Array {
  const { re: outRe } = ifftComplex(re, im);
  return outRe;
}

/**
 * Complex IFFT — returns both real and imaginary parts.
 * Used by envelopeSpectrum to recover the analytic signal.
 */
export function ifftComplex(
  re: Float64Array,
  im: Float64Array,
): { re: Float64Array; im: Float64Array } {
  const N = re.length;

  // Conjugate: negate im
  const negIm = new Float64Array(N);
  for (let i = 0; i < N; i++) negIm[i] = -im[i];

  // Forward FFT on conjugated input
  const { re: fRe, im: fIm } = fftComplex(re, negIm);

  // Conjugate output and divide by N
  const outRe = new Float64Array(N);
  const outIm = new Float64Array(N);
  const invN = 1 / N;
  for (let i = 0; i < N; i++) {
    outRe[i] =  fRe[i] * invN;
    outIm[i] = -fIm[i] * invN;
  }

  return { re: outRe, im: outIm };
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Core FFT operating on separate re/im arrays (already power-of-two length).
 * Mutates neither input; returns new arrays.
 */
function fftComplex(
  xRe: Float64Array,
  xIm: Float64Array,
): { re: Float64Array; im: Float64Array } {
  const N = xRe.length;
  const re = new Float64Array(xRe);
  const im = new Float64Array(xIm);

  const bits = Math.log2(N);

  // Bit-reversal
  for (let i = 0; i < N; i++) {
    const j = reverseBits(i, bits);
    if (j > i) {
      let tmp = re[i]; re[i] = re[j]; re[j] = tmp;
      tmp = im[i]; im[i] = im[j]; im[j] = tmp;
    }
  }

  // Butterfly passes
  for (let s = 1; s <= bits; s++) {
    const m = 1 << s;
    const half = m >> 1;
    const wRe = Math.cos((2 * Math.PI) / m);
    const wIm = -Math.sin((2 * Math.PI) / m);

    for (let k = 0; k < N; k += m) {
      let twRe = 1.0;
      let twIm = 0.0;

      for (let j = 0; j < half; j++) {
        const uRe = re[k + j];
        const uIm = im[k + j];
        const tRe = twRe * re[k + j + half] - twIm * im[k + j + half];
        const tIm = twRe * im[k + j + half] + twIm * re[k + j + half];

        re[k + j]        = uRe + tRe;
        im[k + j]        = uIm + tIm;
        re[k + j + half] = uRe - tRe;
        im[k + j + half] = uIm - tIm;

        const nextTwRe = twRe * wRe - twIm * wIm;
        const nextTwIm = twRe * wIm + twIm * wRe;
        twRe = nextTwRe;
        twIm = nextTwIm;
      }
    }
  }

  return { re, im };
}

/** Reverse the bottom `bits` bits of `n`. */
function reverseBits(n: number, bits: number): number {
  let result = 0;
  for (let i = 0; i < bits; i++) {
    result = (result << 1) | (n & 1);
    n >>= 1;
  }
  return result;
}
