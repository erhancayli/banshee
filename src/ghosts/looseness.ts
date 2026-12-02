/**
 * src/ghosts/looseness.ts
 * Ghost signal with a mechanical looseness fault.
 *
 * Looseness injects many harmonics (1×–10×) and a 0.5× sub-harmonic.
 *
 * PRNG call sequence:
 *   1.  φ1       = prng() * 2π        (1× phase)
 *   2.  φ2       = prng() * 2π        (2× phase)
 *   3.  A1_extra = prng() * 0.06 + 0.02  → U(0.02, 0.08)
 *   4.  A2_extra = prng() * 0.06 + 0.02
 *   5–20. For k = 3..10: A_k = prng() * 0.06 + 0.02, φ_k = prng() * 2π
 *   21+. Per-sample noise (if snrDb < Infinity)
 */

import type { MachineProfile } from '../types';
import { mulberry32, gaussian } from './prng';

export function makeLooseness(
  profile: MachineProfile,
  fs: number,
  durationS: number,
  seed: number,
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

  // --- PRNG draws (must come before noise loop) ---
  const phi1 = prng() * 2 * Math.PI;
  const phi2 = prng() * 2 * Math.PI;
  const A1_extra = prng() * 0.06 + 0.02;
  const A2_extra = prng() * 0.06 + 0.02;

  // Higher harmonics k = 3..10
  const higherAmps: number[] = [];
  const higherPhases: number[] = [];
  for (let k = 3; k <= 10; k++) {
    higherAmps.push(prng() * 0.06 + 0.02);
    higherPhases.push(prng() * 2 * Math.PI);
  }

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

    // 1× with raised amplitude
    let s = (att1 * 0.05 + A1_extra) * Math.sin(2 * Math.PI * fr * t + phi1);
    // 2× with raised amplitude
    s += (0.03 + A2_extra) * Math.sin(2 * Math.PI * 2 * fr * t + phi2);
    // 3×..10×
    for (let i = 0; i < higherAmps.length; i++) {
      const k = i + 3;
      s += higherAmps[i] * Math.sin(2 * Math.PI * k * fr * t + higherPhases[i]);
    }
    // 0.5× sub-harmonic (fixed amplitude, no random phase per spec)
    s += 0.04 * Math.sin(2 * Math.PI * 0.5 * fr * t);
    // Mains hum
    s += 0.04 * Math.sin(2 * Math.PI * 2 * lineHz * t);

    if (addNoise) {
      s += sigma * gaussian(prng);
    }

    x[n] = s * gain;
  }

  return x;
}
