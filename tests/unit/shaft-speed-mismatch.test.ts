import { describe, expect, it } from 'vitest'
import { imbalance } from '../../src/detectors/imbalance'
import { misalignment } from '../../src/detectors/misalignment'
import { mechanicalLooseness } from '../../src/detectors/mechanical-looseness'
import { SPEED_MISMATCH_NOTE, diagnose } from '../../src/detectors/diagnose'
import { speedsAgree } from '../../src/dsp/shaft-rules'
import type { Analysis, Detector, Features, MachineProfile, OrderFeature } from '../../src/types'
import { mkOrders } from '../helpers/orders'

const M: MachineProfile = { id: 'm', name: 'm', type: 'fan', rpmNominal: 1430, lineHz: 50 }
const NOMINAL_HZ = 1430 / 60 // 23.83 Hz: the fingerprint speed in the field test
const MEASURED_HZ = 1275 / 60 // 21.25 Hz: measured speed in the field test

const healthy = mkOrders({ 1: [-30, 30], 2: [-34, 25] })
/** Imbalance: 1x grew +10 dB against 2x. */
const imbalanced = mkOrders({ 1: [-20, 30], 2: [-34, 25] })
/** Misalignment: 2x grew +19 dB against 1x (the field case). */
const misaligned = mkOrders({ 1: [-30, 30], 2: [-15, 30] })
/** Looseness: eight new strong orders. */
const loose = mkOrders({
  1: [-30, 30], 2: [-34, 25], 3: [-40, 12], 4: [-40, 12], 5: [-40, 12], 6: [-40, 12], 7: [-40, 12], 8: [-40, 12], 9: [-40, 12], 10: [-40, 12],
})

function an(orders: OrderFeature[], speedHz: number): Analysis {
  const spec = { f: Float64Array.from([0, 1, 2, 3]), S: Float64Array.from([0.1, 0.1, 0.1, 0.1]), df: 1 }
  return {
    fs: 48000,
    raw: spec,
    env: { ...spec, band: [1000, 3000], kurtosis: 3 },
    speedHz,
    speedConfidence: 'high',
    quality: { durationS: 10, clipped: false, rmsDbfs: -60 },
    features: { speedHz, orders, recordedAt: '2026-01-01T00:00:00Z' },
  }
}
const base = (orders: OrderFeature[], speedHz: number): Features => ({ speedHz, orders, recordedAt: '2026-01-01T00:00:00Z' })

const CASES: [string, Detector, OrderFeature[]][] = [
  ['imbalance', imbalance, imbalanced],
  ['misalignment', misalignment, misaligned],
  ['mechanical-looseness', mechanicalLooseness, loose],
]

describe('speedsAgree', () => {
  it('accepts up to 3 % difference and rejects more', () => {
    expect(speedsAgree(24.17, 24.17)).toBe(true)
    expect(speedsAgree(24.17 * 1.03, 24.17)).toBe(true)
    expect(speedsAgree(24.17 * 0.97, 24.17)).toBe(true)
    expect(speedsAgree(24.17 * 1.031, 24.17)).toBe(false)
    expect(speedsAgree(24.17 * 0.969, 24.17)).toBe(false)
  })
  it('the field case (1275 rpm vs 1430 rpm) disagrees', () => {
    expect(speedsAgree(MEASURED_HZ, NOMINAL_HZ)).toBe(false)
  })
  it('rejects non-positive and non-finite speeds', () => {
    expect(speedsAgree(0, 24)).toBe(false)
    expect(speedsAgree(24, 0)).toBe(false)
    expect(speedsAgree(NaN, 24)).toBe(false)
  })
})

describe('shaft detectors skip the baseline comparison when the speeds differ', () => {
  for (const [name, det, orders] of CASES) {
    it(`${name}: fires at the same speed, null when speed differs by more than 3 %`, () => {
      expect(det.detect(an(orders, 24.17), M, base(healthy, 24.17))).not.toBeNull()
      expect(det.detect(an(orders, 24.17), M, base(healthy, 24.17 * 1.02))).not.toBeNull()
      expect(det.detect(an(orders, MEASURED_HZ), M, base(healthy, NOMINAL_HZ))).toBeNull()
      expect(det.detect(an(orders, 24.17), M, base(healthy, 24.17 * 1.04))).toBeNull()
    })
  }
})

describe('diagnose speed-mismatch note', () => {
  it('adds the note and reports no shaft finding in the field case', () => {
    const d = diagnose(an(misaligned, MEASURED_HZ), M, base(healthy, NOMINAL_HZ), { isSample: false })
    expect(d.findings).toEqual([])
    expect(d.health).toBe('Silent')
    expect(d.notes.map((n) => n.text)).toContain(SPEED_MISMATCH_NOTE)
    expect(SPEED_MISMATCH_NOTE).toBe(
      'The speed differs from the healthy fingerprint, so I skipped the shaft comparison. Record at the same speed as the fingerprint.',
    )
  })
  it('no note when the speeds agree, and the fault is still found', () => {
    const d = diagnose(an(misaligned, 24.17), M, base(healthy, 24.2), { isSample: false })
    expect(d.findings.map((f) => f.faultId)).toContain('misalignment')
    expect(d.notes.map((n) => n.text)).not.toContain(SPEED_MISMATCH_NOTE)
  })
  it('no note without a baseline', () => {
    const d = diagnose(an(misaligned, MEASURED_HZ), M, undefined, { isSample: false })
    expect(d.notes.map((n) => n.text)).not.toContain(SPEED_MISMATCH_NOTE)
  })
})

describe('a finding never has confidence 0', () => {
  it('imbalance and misalignment: exactly at the watch threshold (+6 dB) return null, above it confidence > 0', () => {
    const at = (d: number) => mkOrders({ 1: [-30 + d, 30], 2: [-34, 25] }) // d12 = 4 + d... baseline d12 = 4
    // baseline d12 = (-30) - (-34) = 4; current d12 = 4 + d, so growth = d
    expect(imbalance.detect(an(at(6), 24.17), M, base(healthy, 24.17))).toBeNull()
    const f = imbalance.detect(an(at(6.5), 24.17), M, base(healthy, 24.17))
    expect(f).not.toBeNull()
    expect(f!.confidence).toBeGreaterThan(0)
    const mis = (d: number) => mkOrders({ 1: [-30, 30], 2: [-34 + d, 30] })
    expect(misalignment.detect(an(mis(6), 24.17), M, base(healthy, 24.17))).toBeNull()
    expect(misalignment.detect(an(mis(6.5), 24.17), M, base(healthy, 24.17))!.confidence).toBeGreaterThan(0)
  })
  it('mechanical-looseness: exactly 3 new strong orders is a watch with confidence above 0', () => {
    const three = mkOrders({ 1: [-30, 30], 2: [-34, 25], 3: [-40, 12], 4: [-40, 12], 5: [-40, 12] })
    const f = mechanicalLooseness.detect(an(three, 24.17), M, base(healthy, 24.17))
    expect(f).not.toBeNull()
    expect(f!.severity).toBe('watch')
    expect(f!.confidence).toBeGreaterThan(0)
    const four = mkOrders({ 1: [-30, 30], 2: [-34, 25], 3: [-40, 12], 4: [-40, 12], 5: [-40, 12], 6: [-40, 12] })
    const f4 = mechanicalLooseness.detect(an(four, 24.17), M, base(healthy, 24.17))!
    expect(f4.confidence).toBeGreaterThan(f!.confidence)
    expect(f4.confidence).toBeLessThan(1)
  })
  it('no shaft detector ever returns a finding with confidence <= 0 across a sweep', () => {
    for (let d = 5; d <= 12; d += 0.25) {
      const imb = mkOrders({ 1: [-30 + d, 30], 2: [-34, 25] })
      const mis = mkOrders({ 1: [-30, 30], 2: [-34 + d, 30] })
      for (const [det, o] of [[imbalance, imb], [misalignment, mis]] as const) {
        const f = det.detect(an(o, 24.17), M, base(healthy, 24.17))
        if (f) expect(f.confidence).toBeGreaterThan(0)
      }
    }
    for (let n = 0; n <= 8; n++) {
      const spec: Record<number, [number, number]> = { 1: [-30, 30], 2: [-34, 25] }
      for (let k = 3; k < 3 + n; k++) spec[k] = [-40, 12]
      const f = mechanicalLooseness.detect(an(mkOrders(spec), 24.17), M, base(healthy, 24.17))
      if (f) expect(f.confidence).toBeGreaterThan(0)
    }
  })
})
