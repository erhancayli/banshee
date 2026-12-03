import type { HealthState } from '../detectors/diagnose'
import type { Bearing } from '../types'
import { bearingKinematics } from '../dsp/kinematics'

export type MachineOrigin = 'own' | 'sample' | 'ghost'

/** Spirit line per health state on the Diagnosis page. */
export const HEALTH_LINE: Record<HealthState, string> = {
  Silent: 'Silent. I hear nothing wrong in this machine.',
  Whispering: 'Shh… the machine is whispering. Keep an eye on it.',
  Wailing: "It's wailing. Here's why.",
}

export type OriginTag = { text: 'Simulated' | 'Real recording'; kind: 'simulated' | 'real' } | null

/** Tag shown next to the health badge: samples use their own flag, ghosts are simulated, own recordings get none. */
export function originTag(origin: MachineOrigin, sampleSimulated: boolean | null): OriginTag {
  if (origin === 'own') return null
  if (origin === 'ghost' || sampleSimulated !== false) return { text: 'Simulated', kind: 'simulated' }
  return { text: 'Real recording', kind: 'real' }
}

/** Raw spectrum x range: 0 → min(max(12·speedHz, 200), 1500) Hz. */
export function rawChartRange(speedHz: number): [number, number] {
  return [0, Math.min(Math.max(12 * speedHz, 200), 1500)]
}

/** Envelope x range: 0 → min(4·BPFI, 900) Hz with a bearing, else 0 → min(max(8·speedHz, 150), 600) Hz. */
export function envelopeChartRange(speedHz: number, bearing?: Bearing): [number, number] {
  if (bearing) return [0, Math.min(4 * bearingKinematics(bearing, speedHz).BPFI, 900)]
  return [0, Math.min(Math.max(8 * speedHz, 150), 600)]
}
