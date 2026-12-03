/**
 * src/ghosts/bearing.ts
 * Ghost signal with a bearing fault (outer or inner race).
 *
 * Impact model:
 *   - Impacts spaced at 1/fFault seconds with 1 % Gaussian jitter.
 *   - Each impact excites a resonance at fRes with damping ζ = 0.05, ring length 10 ms.
 *   - Inner race: amplitude modulated by shaft rotation (0.6 + 0.4·cos(2π·fr·t_i)).
 *
 * PRNG usage:
 *   - Seed `seed`   → mulberry32(seed)   → passed to makeHealthy (noiseless) for the
 *     background (healthy) signal; this consumes φ1, φ2 from the sequence.
 *   - Mixed seed `(seed ^ 0x9e3779b9) >>> 0` → mulberry32(seed+1) → used for jitter and noise in the impact train.
 */

import type { MachineProfile } from '../types';
import { mulberry32, gaussian } from './prng';
import { makeHealthy } from './healthy';
import { bearingKinematics } from '../dsp/kinematics';

export function makeBearingFault(
  profile: MachineProfile,
  fs: number,
  durationS: number,
  seed: number,
  faultType: 'BPFO' | 'BPFI',
  fRes: number,
  snrDb: number,
  options?: {
    gainDb?: number;
    fundamentalAttenuationDb?: number;
  },
): Float32Array {
  const gainDb = options?.gainDb ?? 0;
  const fundamentalAttenuationDb = options?.fundamentalAttenuationDb ?? 0;

  const N = Math.round(fs * durationS);
  const fr = profile.rpmNominal / 60;

  // 1. Noiseless healthy background (consumes φ1, φ2 from seed)
  const background = makeHealthy(profile, fs, durationS, seed, {
    gainDb: 0,
    snrDb: Infinity,
    fundamentalAttenuationDb,
  });

  // 2. Bearing fault frequency
  if (!profile.bearing) throw new Error('makeBearingFault requires profile.bearing');
  const kin = bearingKinematics(profile.bearing, fr);
  const fFault = faultType === 'BPFO' ? kin.BPFO : kin.BPFI;

  // 3. Impact train — separate PRNG
  const impactPrng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const ringLen = Math.round(0.01 * fs); // 10 ms
  const zeta = 0.05;
  const impacts = new Float32Array(N);

  let tNext = 0;
  while (tNext < durationS) {
    const tI = tNext;
    const idxStart = Math.round(tI * fs);
    for (let r = 0; r < ringLen; r++) {
      const tR = r / fs;
      let amp =
        Math.exp(-zeta * 2 * Math.PI * fRes * tR) *
        Math.sin(2 * Math.PI * fRes * tR);
      if (faultType === 'BPFI') {
        amp *= 0.6 + 0.4 * Math.cos(2 * Math.PI * fr * tI);
      }
      const idx = idxStart + r;
      if (idx < N) {
        impacts[idx] += amp;
      }
    }
    const jitter = gaussian(impactPrng) * 0.01;
    tNext += (1 / fFault) * (1 + jitter);
  }

  // 4. P_ref = mean(impacts²)
  let sumSq = 0;
  for (let n = 0; n < N; n++) sumSq += impacts[n] * impacts[n];
  const pRef = N > 0 && sumSq > 0 ? sumSq / N : 0.0105;

  // 5. Composite signal (background + impacts)
  const x = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    x[n] = background[n] + impacts[n];
  }

  // 6. Add noise
  const sigma = Math.sqrt(pRef / Math.pow(10, snrDb / 10));
  for (let n = 0; n < N; n++) {
    x[n] += sigma * gaussian(impactPrng);
  }

  // 7. Apply gain
  const gain = Math.pow(10, gainDb / 20);
  if (gain !== 1) {
    for (let n = 0; n < N; n++) {
      x[n] *= gain;
    }
  }

  return x;
}
