/**
 * src/ghosts/healthy.ts
 * Generates a healthy-machine background signal for the ghost simulator.
 * Pure function — no DOM, no network, no localStorage.
 */

import type { MachineProfile } from '../types';
import { mulberry32, gaussian } from './prng';

/**
 * makeHealthy — synthesises a healthy-background signal.
 *
 * Signal model:
 *   att1·0.05·sin(2π·fr·t + φ1)   ← 1× (attenuated to emulate mic roll-off)
 *   + 0.03·sin(2π·2·fr·t + φ2)    ← 2×
 *   + 0.04·sin(2π·2·lineHz·t)      ← mains hum
 *   + Gaussian noise at the given SNR (relative to P_ref = 0.0105)
 *
 * @param profile   Machine configuration (rpmNominal, lineHz).
 * @param fs        Sample rate in Hz.
 * @param durationS Duration in seconds.
 * @param seed      PRNG seed — same seed → byte-identical output.
 * @param options   gainDb (default 0), snrDb (default Infinity = no noise),
 *                  fundamentalAttenuationDb (default 0 — set to 25 to emulate
 *                  phone-microphone roll-off at low frequencies).
 */
export function makeHealthy(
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

  // Draw random phases from the PRNG before generating samples so that
  // any other ghost function that calls makeHealthy with the same seed
  // will produce the same phase values.
  const phi1 = prng() * 2 * Math.PI;
  const phi2 = prng() * 2 * Math.PI;

  const att1 = Math.pow(10, -fundamentalAttenuationDb / 20);
  const fr = profile.rpmNominal / 60;
  const lineHz = profile.lineHz;

  // Reference noise power (fixed constant shared across all ghost functions)
  const P_REF = 0.0105;
  const addNoise = isFinite(snrDb);
  const sigma = addNoise ? Math.sqrt(P_REF / Math.pow(10, snrDb / 10)) : 0;

  const gain = Math.pow(10, gainDb / 20);

  const x = new Float32Array(N);
  for (let n = 0; n < N; n++) {
    const t = n / fs;
    let s =
      att1 * 0.05 * Math.sin(2 * Math.PI * fr * t + phi1) +
      0.03 * Math.sin(2 * Math.PI * 2 * fr * t + phi2) +
      0.04 * Math.sin(2 * Math.PI * 2 * lineHz * t);

    if (addNoise) {
      s += sigma * gaussian(prng);
    }

    x[n] = s * gain;
  }

  return x;
}
