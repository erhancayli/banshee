import type { Detector, MachineProfile, Features } from '../types';

export interface RegistryEntry {
  detector: Detector;
  ghost: (seed: number, options: { gainDb?: number; snrDb?: number }) => Float32Array;
  profile: MachineProfile;
}

export const registry: RegistryEntry[] = [];
