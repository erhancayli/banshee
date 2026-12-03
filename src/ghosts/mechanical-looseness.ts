/**
 * src/ghosts/mechanical-looseness.ts
 * Ghost recipe for grimoire page `mechanical-looseness`.
 *
 * Healthy background with 1x and 2x raised by U(0.02, 0.08) each, orders k = 3..10 with
 * amplitude U(0.02, 0.08) and random phase, and 0.04·sin(2π·0.5·fr·t). All amplitudes are
 * drawn from the seed (see makeLooseness), so "severity" is fixed by the page recipe;
 * the parameters are speed, SNR (default 10 = clean recording) and gain.
 */
import type { MachineProfile } from '../types';
import { makeLooseness } from './looseness';

export interface LoosenessGhostOptions {
  speedRpm?: number;
  snrDb?: number;
  gainDb?: number;
  durationS?: number;
  fs?: number;
}

export function makeMechanicalLooseness(
  profile: MachineProfile,
  seed: number,
  options: LoosenessGhostOptions = {},
): Float32Array {
  return makeLooseness(
    { ...profile, rpmNominal: options.speedRpm ?? profile.rpmNominal },
    options.fs ?? 48000,
    options.durationS ?? 6,
    seed,
    { snrDb: options.snrDb ?? 10, gainDb: options.gainDb ?? 0 },
  );
}