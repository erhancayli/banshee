import type { Bearing, LineHz, MachineProfile } from '../types'

export const RPM_MIN = 60
export const RPM_MAX = 20000

export const MACHINE_TYPES = ['motor', 'pump', 'fan', 'gearbox', 'other'] as const
export type MachineType = (typeof MACHINE_TYPES)[number]

export type BearingChoice = 'unknown' | '6205' | 'custom'

export const BEARING_CHOICES: ReadonlyArray<{ value: BearingChoice; label: string }> = [
  { value: 'unknown', label: "I don't know" },
  { value: '6205', label: '6205 (CWRU test-rig geometry)' },
  { value: 'custom', label: 'Custom geometry…' },
]

/**
 * Preset geometries. 6205 is the CWRU test-rig geometry from tech.md.
 */
export const BEARING_PRESETS: Record<Exclude<BearingChoice, 'unknown' | 'custom'>, Bearing> = {
  '6205': { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205 (CWRU test-rig geometry)' },
}

/** Raw form values: everything the user typed stays a string until validated. */
export interface MachineCardForm {
  name: string
  type: MachineType
  rpm: string
  lineHz: LineHz
  bearingChoice: BearingChoice
  n: string
  dMm: string
  DMm: string
  phiDeg: string
  blades: string
}

export interface MachineCardErrors {
  name?: string
  rpm?: string
  bearing?: string
  blades?: string
}

export interface MachineCardResult {
  errors: MachineCardErrors
  valid: boolean
  /** Present only when `valid`. */
  profile?: MachineProfile
}

function num(s: string): number {
  const t = s.trim()
  return t === '' ? NaN : Number(t)
}

/** Pure: returns the inline error for a custom bearing, or undefined when it is valid. */
export function validateCustomBearing(f: Pick<MachineCardForm, 'n' | 'dMm' | 'DMm' | 'phiDeg'>): string | undefined {
  const n = num(f.n)
  const d = num(f.dMm)
  const D = num(f.DMm)
  const phi = num(f.phiDeg)
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 3) return 'Ball count n must be a whole number of at least 3.'
  if (!Number.isFinite(d) || d <= 0) return 'Ball diameter d must be greater than 0 mm.'
  if (!Number.isFinite(D) || D <= 0) return 'Pitch diameter D must be greater than 0 mm.'
  if (d >= D) return 'Ball diameter d must be smaller than pitch diameter D.'
  if (!Number.isFinite(phi) || phi < 0 || phi >= 90) return 'Contact angle must be between 0 and 90 degrees.'
  return undefined
}

/** Pure: validates the form and builds the MachineProfile. `id` is supplied by the caller. */
export function validateMachineCard(f: MachineCardForm, id: string): MachineCardResult {
  const errors: MachineCardErrors = {}

  if (f.name.trim() === '') errors.name = 'Please give the machine a name.'

  const rpm = num(f.rpm)
  if (!Number.isFinite(rpm) || rpm < RPM_MIN || rpm > RPM_MAX) {
    errors.rpm = `Nameplate speed must be a number between ${RPM_MIN} and ${RPM_MAX.toLocaleString('en-US').replace(',', ' ')} rpm.`
  }

  let bearing: Bearing | undefined
  if (f.bearingChoice === 'custom') {
    const msg = validateCustomBearing(f)
    if (msg) errors.bearing = msg
    else bearing = { n: num(f.n), dMm: num(f.dMm), DMm: num(f.DMm), phiDeg: num(f.phiDeg), label: 'Custom' }
  } else if (f.bearingChoice !== 'unknown') {
    bearing = { ...BEARING_PRESETS[f.bearingChoice] }
  }

  let blades: number | undefined
  if (f.type === 'fan' && f.blades.trim() !== '') {
    const b = num(f.blades)
    if (!Number.isInteger(b) || b < 1 || b > 100) errors.blades = 'Blade count must be a whole number from 1 to 100.'
    else blades = b
  }

  const valid = Object.keys(errors).length === 0
  if (!valid) return { errors, valid }

  const profile: MachineProfile = {
    id,
    name: f.name.trim(),
    type: f.type,
    rpmNominal: rpm,
    lineHz: f.lineHz,
  }
  if (bearing) profile.bearing = bearing
  if (blades !== undefined) profile.blades = blades
  return { errors, valid, profile }
}

/** Pure: which preset (if any) a stored bearing corresponds to, for editing. */
export function bearingChoiceOf(b: Bearing | undefined): BearingChoice {
  if (!b) return 'unknown'
  // Anything that is not exactly the 6205 geometry (including former 6203/6204/6206/6305 presets) is shown as custom.
  const p = BEARING_PRESETS['6205']
  if (p.n === b.n && p.dMm === b.dMm && p.DMm === b.DMm && p.phiDeg === b.phiDeg && b.label !== 'Custom') return '6205'
  return 'custom'
}

export function emptyForm(): MachineCardForm {
  return {
    name: '',
    type: 'motor',
    rpm: '1450',
    lineHz: 50,
    bearingChoice: 'unknown',
    n: '9',
    dMm: '',
    DMm: '',
    phiDeg: '0',
    blades: '',
  }
}

export function formFromProfile(p: MachineProfile): MachineCardForm {
  const b = p.bearing
  return {
    name: p.name,
    type: p.type,
    rpm: String(p.rpmNominal),
    lineHz: p.lineHz,
    bearingChoice: bearingChoiceOf(b),
    n: b ? String(b.n) : '9',
    dMm: b ? String(b.dMm) : '',
    DMm: b ? String(b.DMm) : '',
    phiDeg: b ? String(b.phiDeg) : '0',
    blades: p.blades !== undefined ? String(p.blades) : '',
  }
}
