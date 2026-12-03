/**
 * src/ghosts/bearing-inner-race.ts
 * Ghost recipe for grimoire page `bearing-inner-race`.
 *
 * Healthy background + impacts at BPFI, impact amplitude 0.6 + 0.4·cos(2π·fr·t_i),
 * each exciting a resonance f_res (damping 0.05, 10 ms ring); see makeBearingFault.
 *
 * "Severity" of a bearing ghost is the impact-to-noise ratio, i.e. `snrDb`.
 */
import type { MachineProfile } from '../types';
import { makeBearingFault } from './bearing';
import { mulberry32 } from './prng';

export interface InnerRaceGhostOptions {
  /** Shaft speed of the ghost in rpm. Default: profile.rpmNominal. */
  speedRpm?: number;
  /** Impact-to-noise ratio in dB (page range −10…10). Default 0. */
  snrDb?: number;
  /** Resonance frequency in Hz (2500…7000). Default: drawn from the seed. */
  fResHz?: number;
  gainDb?: number;
  durationS?: number;
  fs?: number;
}

export function makeBearingInnerRace(
  profile: MachineProfile,
  seed: number,
  options: InnerRaceGhostOptions = {},
): Float32Array {
  const fs = options.fs ?? 48000;
  const durationS = options.durationS ?? 6;
  const fResHz =
    options.fResHz ?? 2500 + 4500 * mulberry32((seed ^ 0x5bd1e995) >>> 0)();
  const actual: MachineProfile = {
    ...profile,
    rpmNominal: options.speedRpm ?? profile.rpmNominal,
  };
  return makeBearingFault(actual, fs, durationS, seed, 'BPFI', fResHz, options.snrDb ?? 0, {
    gainDb: options.gainDb ?? 0,
  });
}
