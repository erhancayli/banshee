/**
 * Unit tests for src/dsp/fft.ts
 * Covers: nextPow2, fft round-trip, Parseval, ifftComplex.
 */
import { describe, it, expect } from 'vitest';
import { nextPow2, fft, ifft, ifftComplex } from '../../src/dsp/fft';
import { welch } from '../../src/dsp/welch';
import { shaftOrderFeatures } from '../../src/dsp/orders';

// ---------------------------------------------------------------------------
// nextPow2
// ---------------------------------------------------------------------------
describe('nextPow2', () => {
  it('returns 1 for n <= 1', () => {
    expect(nextPow2(0)).toBe(1);
    expect(nextPow2(1)).toBe(1);
  });

  it('returns exact power when n is already a power of two', () => {
    expect(nextPow2(2)).toBe(2);
    expect(nextPow2(4)).toBe(4);
    expect(nextPow2(1024)).toBe(1024);
  });

  it('rounds up non-powers', () => {
    expect(nextPow2(3)).toBe(4);
    expect(nextPow2(5)).toBe(8);
    expect(nextPow2(1000)).toBe(1024);
    expect(nextPow2(65535)).toBe(65536);
  });
});

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
function makeTone(N: number, freq: number, fs: number, amp = 1): Float64Array {
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) x[i] = amp * Math.sin(2 * Math.PI * freq * i / fs);
  return x;
}

function maxAbsErr(a: Float64Array, b: Float64Array): number {
  let err = 0;
  for (let i = 0; i < a.length; i++) err = Math.max(err, Math.abs(a[i] - b[i]));
  return err;
}

// ---------------------------------------------------------------------------
// fft
// ---------------------------------------------------------------------------
describe('fft', () => {
  it('DC input: bin 0 equals N * amplitude, all others near zero', () => {
    const N = 64;
    const x = new Float64Array(N).fill(1);
    const { re, im } = fft(x);
    expect(Math.abs(re[0] - N)).toBeLessThan(1e-10);
    expect(Math.abs(im[0])).toBeLessThan(1e-10);
    for (let k = 1; k < N; k++) {
      expect(Math.abs(re[k])).toBeLessThan(1e-10);
      expect(Math.abs(im[k])).toBeLessThan(1e-10);
    }
  });

  it('zero-pads to next power of two', () => {
    const x = new Float64Array(100).fill(1);
    const { re } = fft(x);
    expect(re.length).toBe(128);
  });

  it('Parseval relation holds within 1e-6 relative error', () => {
    const fs = 1024;
    const x = makeTone(fs, 100, fs, 0.7);
    const { re, im } = fft(x);
    const N = re.length;

    let freqPower = 0;
    for (let k = 0; k < N; k++) freqPower += re[k] ** 2 + im[k] ** 2;
    freqPower /= N;

    let timePower = 0;
    for (let n = 0; n < x.length; n++) timePower += x[n] ** 2;

    const relErr = Math.abs(freqPower - timePower) / (timePower || 1);
    expect(relErr).toBeLessThan(1e-6);
  });
});

// ---------------------------------------------------------------------------
// ifft round-trip
// ---------------------------------------------------------------------------
describe('ifft round-trip', () => {
  it('recovers original signal within 1e-9 max absolute error', () => {
    const fs = 512;
    const x = makeTone(fs, 50, fs, 0.9);
    const { re, im } = fft(x);
    const recovered = ifft(re, im);

    // recovered is length N (nextPow2); compare only the original samples
    const err = maxAbsErr(x, recovered.subarray(0, x.length));
    expect(err).toBeLessThan(1e-9);
  });

  it('round-trip on a random-ish signal', () => {
    const N = 256;
    const x = new Float64Array(N);
    for (let i = 0; i < N; i++) x[i] = Math.sin(i * 0.3) * Math.cos(i * 0.07);
    const { re, im } = fft(x);
    const recovered = ifft(re, im);
    const err = maxAbsErr(x, recovered.subarray(0, N));
    expect(err).toBeLessThan(1e-9);
  });
});

// ---------------------------------------------------------------------------
// ifftComplex
// ---------------------------------------------------------------------------
describe('ifftComplex', () => {
  it('real part matches ifft', () => {
    const x = makeTone(256, 30, 512);
    const { re, im } = fft(x);
    const scalar = ifft(re, im);
    const { re: cRe } = ifftComplex(re, im);
    const err = maxAbsErr(scalar, cRe);
    expect(err).toBeLessThan(1e-14);
  });

  it('imaginary part is near-zero for a real input spectrum', () => {
    // A real time-domain signal has conjugate-symmetric spectrum, so IFFT
    // imaginary part should be numerically zero.
    const x = makeTone(256, 30, 512);
    const { re, im } = fft(x);
    const { im: outIm } = ifftComplex(re, im);
    let maxIm = 0;
    for (let i = 0; i < outIm.length; i++) maxIm = Math.max(maxIm, Math.abs(outIm[i]));
    expect(maxIm).toBeLessThan(1e-12);
  });
});

// ---------------------------------------------------------------------------
// Welch amplitude calibration (Requirements 6.4)
// ---------------------------------------------------------------------------
describe('welch amplitude calibration', () => {
  // fs = 8192 -> nper = 8192, df = 1 Hz, so f0 = 1000 Hz sits exactly on a bin.
  const fs = 8192;
  const nper = nextPow2(Math.round(fs));
  const A = 0.37;
  const f0 = 1000;

  // Same (symmetric) Hann window as src/dsp/welch.ts
  let hannSum = 0;
  for (let n = 0; n < nper; n++) hannSum += 0.5 * (1 - Math.cos((2 * Math.PI * n) / (nper - 1)));
  const expected = (A * hannSum) / 2;

  const x = makeTone(3 * fs, f0, fs, A);
  const spec = welch(x, fs);

  it('Welch peak is within 10% of A * hannSum / 2', () => {
    let peak = 0;
    for (let i = 0; i < spec.S.length; i++) peak = Math.max(peak, spec.S[i]);
    expect(Math.abs(peak - expected) / expected).toBeLessThan(0.1);
  });

  it('shaftOrderFeatures levelDb matches 20*log10(A * hannSum / 2) within 1 dB', () => {
    const fr = 250; // order k = 4 lands on 1000 Hz
    const feats = shaftOrderFeatures(spec, fr);
    const o = feats.find((e) => e.k === 4)!;
    expect(Math.abs(o.levelDb - 20 * Math.log10(expected))).toBeLessThan(1);
  });
});

// ---------------------------------------------------------------------------
// Large round trip
// ---------------------------------------------------------------------------
describe('fft/ifft 2^20 round trip', () => {
  it('max |ifft(fft(x)) - x| < 1e-9', () => {
    const N = 1 << 20;
    const x = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      x[i] = Math.sin(i * 0.013) + 0.5 * Math.cos(i * 0.31) + 0.25 * Math.sin(i * 1.7);
    }
    const { re, im } = fft(x);
    const y = ifft(re, im);
    expect(maxAbsErr(x, y.subarray(0, N))).toBeLessThan(1e-9);
  }, 60000);
});
