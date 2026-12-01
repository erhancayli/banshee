/**
 * src/dsp/kinematics.ts
 * Bearing fault frequency kinematics.
 * Pure function — no DOM, no network, no side effects.
 *
 * Given a bearing geometry and shaft frequency, computes:
 *   BPFO  — Ball Pass Frequency Outer race
 *   BPFI  — Ball Pass Frequency Inner race
 *   BSF   — Ball Spin Frequency
 *   FTF   — Fundamental Train Frequency (cage)
 *
 * Identities (relative error < 1e-12):
 *   BPFO + BPFI = n · fr
 *   FTF = BPFO / n
 */

import type { Bearing } from '../types';

/**
 * Compute bearing fault frequencies from geometry and shaft speed.
 *
 * @param profile  Bearing geometry: n balls, dMm ball diameter, DMm pitch diameter, phiDeg contact angle.
 * @param fr       Shaft rotation frequency in Hz.
 * @returns        { BPFO, BPFI, BSF, FTF } in Hz.
 */
export function bearingKinematics(
  profile: Bearing,
  fr: number,
): { BPFO: number; BPFI: number; BSF: number; FTF: number } {
  const c = (profile.dMm / profile.DMm) * Math.cos((profile.phiDeg * Math.PI) / 180);
  const BPFO = (profile.n / 2) * fr * (1 - c);
  const BPFI = (profile.n / 2) * fr * (1 + c);
  const BSF  = (profile.DMm / (2 * profile.dMm)) * fr * (1 - c * c);
  const FTF  = (fr / 2) * (1 - c);
  return { BPFO, BPFI, BSF, FTF };
}
