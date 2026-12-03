/**
 * src/ghosts/bearing-outer-race.ts
 * Ghost recipe for grimoire page `bearing-outer-race`.
 *
 * Healthy background + impacts at BPFO (no amplitude modulation), each exciting a
 * resonance f_res with damping 0.05 and 10 ms ring (see makeBearingFault).
 *
 * "Severity" of a bearing ghost is the impact-to-noise ratio, i.e. `snrDb`
 * (the page gives no separate amplitude parameter).
 */
import type { MachineProfile } from '../types';
import { makeBearingFault } from './bearing';
import { mulberry32 } from './prng';

export interface OuterRaceGhostOptions {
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

export const OUTER_RACE_DEFAULTS = { fs: 48000, durationS: 6 } as const;

export function makeBearingOuterRace(
  profile: MachineProfile,
  seed: number,
  options: OuterRaceGhostOptions = {},
): Float32Array {
  const fs = options.fs ?? OUTER_RACE_DEFAULTS.fs;
  const durationS = options.durationS ?? OUTER_RACE_DEFAULTS.durationS;
  const fResHz =
    options.fResHz ?? 2500 + 4500 * mulberry32((seed ^ 0x5bd1e995) >>> 0)();
  const actual: MachineProfile = {
    ...profile,
    rpmNominal: options.speedRpm ?? profile.rpmNominal,
  };
  return makeBearingFault(actual, fs, durationS, seed, 'BPFO', fResHz, options.snrDb ?? 0, {
    gainDb: options.gainDb ?? 0,
  });
}
