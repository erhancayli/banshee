/**
 * src/ghosts/rotor-blade-defect.ts
 * Ghost recipe for grimoire page `rotor-blade-defect` (engineer-validated).
 *
 * x = makeHealthy(...) + A * hp[n] * pulse(t)
 *   hp    = white Gaussian noise (mulberry32(seed + 11)) minus its own 12-sample moving average
 *   g     = fr * U(0.4, 1.0)   (the rotor is slowed by drag; the detector only knows the nameplate)
 *   T     = 1 / g, pulse(t) = exp(-0.5 * (((t mod T) - T/2) / (0.04 * T))^2)
 *   A     = U(0.5, 1.0)
 * PRNG order (seed + 11): g ratio, A, then the noise samples.
 */
import type { MachineProfile } from '../types';
import { makeHealthy } from './healthy';
import { gaussian, mulberry32 } from './prng';

export interface RotorBladeGhostOptions {
  speedRpm?: number;
  snrDb?: number;
  gainDb?: number;
  durationS?: number;
  fs?: number;
}

const MA_LEN = 12;

/** The slowed once-per-revolution frequency and burst amplitude a seed produces. */
export function rotorGhostParams(frHz: number, seed: number): { gHz: number; amp: number } {
  const prng = mulberry32((seed + 11) >>> 0);
  const gHz = frHz * (0.4 + 0.6 * prng());
  const amp = 0.5 + 0.5 * prng();
  return { gHz, amp };
}

export function makeRotorBladeDefect(
  profile: MachineProfile,
  seed: number,
  options: RotorBladeGhostOptions = {},
): Float32Array {
  const fs = options.fs ?? 48000;
  const durationS = options.durationS ?? 6;
  const actual: MachineProfile = { ...profile, rpmNominal: options.speedRpm ?? profile.rpmNominal };
  const fr = actual.rpmNominal / 60;
  const base = makeHealthy(actual, fs, durationS, seed, { snrDb: options.snrDb ?? 10 });
  const N = base.length;

  const prng = mulberry32((seed + 11) >>> 0);
  const g = fr * (0.4 + 0.6 * prng());
  const amp = 0.5 + 0.5 * prng();
  const white = new Float64Array(N);
  for (let n = 0; n < N; n++) white[n] = gaussian(prng);
  // High-pass: subtract the trailing 12-sample moving average.
  const hp = new Float64Array(N);
  let run = 0;
  for (let n = 0; n < N; n++) {
    run += white[n];
    if (n >= MA_LEN) run -= white[n - MA_LEN];
    hp[n] = white[n] - run / Math.min(n + 1, MA_LEN);
  }

  const T = 1 / g;
  const gain = Math.pow(10, (options.gainDb ?? 0) / 20);
  const x = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const t = n / fs;
    const phase = t - Math.floor(t / T) * T;
    const pulse = Math.exp(-0.5 * Math.pow((phase - T / 2) / (0.04 * T), 2));
    x[n] = (base[n] + amp * hp[n] * pulse) * gain;
  }
  return x;
}
