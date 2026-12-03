import type { Detector, MachineProfile, Features } from '../types';
import { bearingOuterRace } from './bearing-outer-race';
import { makeBearingOuterRace } from '../ghosts/bearing-outer-race';
import { bearingInnerRace } from './bearing-inner-race';
import { makeBearingInnerRace } from '../ghosts/bearing-inner-race';
import { imbalance } from './imbalance';
import { makeImbalanceGhost } from '../ghosts/imbalance';
import { misalignment } from './misalignment';
import { makeMisalignmentGhost } from '../ghosts/misalignment';
import { mechanicalLooseness } from './mechanical-looseness';
import { makeMechanicalLooseness } from '../ghosts/mechanical-looseness';

import { rotorBladeDefect } from './rotor-blade-defect';
import { makeRotorBladeDefect } from '../ghosts/rotor-blade-defect';
export interface RegistryEntry {
  detector: Detector;
  ghost: (seed: number, options: { gainDb?: number; snrDb?: number }) => Float32Array;
  profile: MachineProfile;
}

const PROFILE_6205_1450: MachineProfile = {
  id: 'motor-6205-1450',
  name: '6205 motor',
  type: 'motor',
  rpmNominal: 1450,
  lineHz: 50,
  bearing: { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205 (CWRU test-rig geometry)' },
};

/** Small fan without bearing geometry: the rotor ghost is slowed by drag, the nameplate stays. */
const PROFILE_FAN_1450: MachineProfile = {
  id: 'fan-1450',
  name: 'Small fan',
  type: 'fan',
  rpmNominal: 1450,
  lineHz: 50,
};
export const registry: RegistryEntry[] = [
  {
    detector: bearingOuterRace,
    ghost: (seed, options) => makeBearingOuterRace(PROFILE_6205_1450, seed, options),
    profile: PROFILE_6205_1450,
  },
  {
    detector: bearingInnerRace,
    ghost: (seed, options) => makeBearingInnerRace(PROFILE_6205_1450, seed, options),
    profile: PROFILE_6205_1450,
  },
  {
    detector: imbalance,
    ghost: (seed, options) => makeImbalanceGhost(PROFILE_6205_1450, seed, options),
    profile: PROFILE_6205_1450,
  },
  {
    detector: misalignment,
    ghost: (seed, options) => makeMisalignmentGhost(PROFILE_6205_1450, seed, options),
    profile: PROFILE_6205_1450,
  },
  {
    detector: mechanicalLooseness,
    ghost: (seed, options) => makeMechanicalLooseness(PROFILE_6205_1450, seed, options),
    profile: PROFILE_6205_1450,
  },
  {
    detector: rotorBladeDefect,
    ghost: (seed, options) => makeRotorBladeDefect(PROFILE_FAN_1450, seed, options),
    profile: PROFILE_FAN_1450,
  },
];
