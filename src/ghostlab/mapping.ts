/**
 * Ghost Lab mapping (UI only): turns the user's choices into recipe options.
 * Each recipe receives only the options it supports; src/ghosts is never edited.
 */
import type { MachineProfile } from '../types'
import { registry } from '../detectors/registry'
import { makeBearingOuterRace } from '../ghosts/bearing-outer-race'
import { makeBearingInnerRace } from '../ghosts/bearing-inner-race'
import { makeImbalanceGhost } from '../ghosts/imbalance'
import { makeMisalignmentGhost } from '../ghosts/misalignment'
import { makeMechanicalLooseness } from '../ghosts/mechanical-looseness'
import { makeRotorBladeDefect } from '../ghosts/rotor-blade-defect'

export const RPM_MIN = 600
export const RPM_MAX = 2900
export const SNR_MIN = -10
export const SNR_MAX = 10
export const GHOST_DURATION_S = 10
export const GHOST_FS = 48000

export interface GhostChoice {
  faultId: string
  rpm: number
  snrDb: number
  /** 0 (mild) … 1 (severe). Only used by recipes with an amplitude option. */
  severity: number
}

export interface GhostSettings {
  faultId: string
  rpm: number
  snrDb: number
  severity: number
}

export interface GhostSignal {
  samples: Float32Array
  fs: number
  profile: MachineProfile
  settings: GhostSettings
}

/** Fixed seed per fault: same inputs always give the same signal. */
const SEEDS: Record<string, number> = {
  'bearing-outer-race': 1101,
  'bearing-inner-race': 1102,
  imbalance: 1103,
  misalignment: 1104,
  'mechanical-looseness': 1105,
  'rotor-blade-defect': 1106,
}

export function seedFor(faultId: string): number {
  return SEEDS[faultId] ?? 1100
}

export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo
  return Math.min(hi, Math.max(lo, v))
}

export function ghostFaultIds(): string[] {
  return registry.map((r) => r.detector.id)
}

export function clampSettings(c: GhostChoice): GhostSettings {
  return {
    faultId: c.faultId,
    rpm: clamp(c.rpm, RPM_MIN, RPM_MAX),
    snrDb: clamp(c.snrDb, SNR_MIN, SNR_MAX),
    severity: clamp(c.severity, 0, 1),
  }
}

/** Recipe options per fault; keys are exactly what the recipe's option type accepts. */
export function recipeOptions(s: GhostSettings): Record<string, number> {
  const base = { speedRpm: s.rpm, snrDb: s.snrDb, durationS: GHOST_DURATION_S, fs: GHOST_FS }
  switch (s.faultId) {
    case 'imbalance':
      return { ...base, amplitude: 0.1 + 0.3 * s.severity }
    case 'misalignment':
      return { ...base, amplitude: 0.08 + 0.22 * s.severity }
    default:
      // bearing and looseness recipes have no amplitude option
      return base
  }
}

export function makeGhostSignal(choice: GhostChoice): GhostSignal | null {
  const entry = registry.find((r) => r.detector.id === choice.faultId)
  if (!entry) return null
  const settings = clampSettings(choice)
  const seed = seedFor(settings.faultId)
  const opts = recipeOptions(settings)
  const profile: MachineProfile = {
    ...entry.profile,
    id: `ghost-${settings.faultId}`,
    name: 'Simulated ghost',
    rpmNominal: settings.rpm,
  }
  let samples: Float32Array
  switch (settings.faultId) {
    case 'bearing-outer-race':
      samples = makeBearingOuterRace(profile, seed, opts)
      break
    case 'bearing-inner-race':
      samples = makeBearingInnerRace(profile, seed, opts)
      break
    case 'imbalance':
      samples = makeImbalanceGhost(profile, seed, opts)
      break
    case 'misalignment':
      samples = makeMisalignmentGhost(profile, seed, opts)
      break
    case 'mechanical-looseness':
      samples = makeMechanicalLooseness(profile, seed, opts)
      break
    case 'rotor-blade-defect':
      samples = makeRotorBladeDefect(profile, seed, opts)
      break
    default:
      return null
  }
  return { samples, fs: GHOST_FS, profile, settings }
}
