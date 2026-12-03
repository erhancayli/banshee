/**
 * src/ghosts/imbalance.ts
 * Ghost signal with an imbalance fault.
 *
 * Raises the 1× amplitude from 0.05 to (att1 * 0.05 + A) in-phase with the
 * healthy signal — adding with the SAME phase φ1, so the extra amplitude
 * always adds constructively (a random phase would sometimes cancel).
 *
 * PRNG call sequence (must match makeHealthy exactly up to noise):
 *   1. φ1 = prng() * 2π
 *   2. φ2 = prng() * 2π
 *   3. Per-sample noise (if snrDb < Infinity)
 */

import type { MachineProfile } from '../types';
import { mulberry32, gaussian } from './prng';

export function makeImbalance(
  profile: MachineProfile,
  fs: number,
  durationS: number,
  seed: number,
  A: number,
  options?: {
    gainDb?: number;
    snrDb?: number;
    fundamentalAttenuationDb?: number;
  },
): Float32Array {
  const gainDb = options?.gainDb ?? 0;
  const snrDb = options?.snrDb ?? Infinity;
  const fundamentalAttenuationDb = options?.fundamentalAttenuationDb ?? 0;

  const N = Math.round(fs * durationS);
  const prng = mulberry32(seed);

  const phi1 = prng() * 2 * Math.PI;
  const phi2 = prng() * 2 * Math.PI;

  const att1 = Math.pow(10, -fundamentalAttenuationDb / 20);
  const fr = profile.rpmNominal / 60;
  const lineHz = profile.lineHz;

  const P_REF = 0.0105;
  const addNoise = isFinite(snrDb);
  const sigma = addNoise ? Math.sqrt(P_REF / Math.pow(10, snrDb / 10)) : 0;
  const gain = Math.pow(10, gainDb / 20);

  const x = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const t = n / fs;
    let s =
      (att1 * 0.05 + A) * Math.sin(2 * Math.PI * fr * t + phi1) +
      0.03 * Math.sin(2 * Math.PI * 2 * fr * t + phi2) +
      0.04 * Math.sin(2 * Math.PI * 2 * lineHz * t);

    if (addNoise) {
      s += sigma * gaussian(prng);
    }

    x[n] = s * gain;
  }

  return x;
}

/**
 * Page recipe for `imbalance`: A in [0.1, 0.4] (drawn from the seed unless given),
 * SNR in [-5, 10] dB (default 10 = clean recording), optional gain change.
 * "Severity" of this ghost is the amplitude A.
 */
export interface ImbalanceGhostOptions {
  speedRpm?: number;
  amplitude?: number;
  snrDb?: number;
  gainDb?: number;
  durationS?: number;
  fs?: number;
}

export function makeImbalanceGhost(
  profile: MachineProfile,
  seed: number,
  options: ImbalanceGhostOptions = {},
): Float32Array {
  const A = options.amplitude ?? 0.1 + 0.3 * mulberry32((seed ^ 0x7f4a7c15) >>> 0)();
  return makeImbalance(
    { ...profile, rpmNominal: options.speedRpm ?? profile.rpmNominal },
    options.fs ?? 48000,
    options.durationS ?? 6,
    seed,
    A,
    { snrDb: options.snrDb ?? 10, gainDb: options.gainDb ?? 0 },
  );
}