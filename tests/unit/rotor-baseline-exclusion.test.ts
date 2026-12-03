import { describe, expect, it } from 'vitest'
import { rotorBladeDefect } from '../../src/detectors/rotor-blade-defect'
import { ROTOR_NORMAL_PATTERN_NOTE, diagnose } from '../../src/detectors/diagnose'
import { rotorCombSearch } from '../../src/dsp/rotor-comb'
import type { Analysis, Features, MachineProfile, Spectrum } from '../../src/types'

const DF = 0.1
const machine: MachineProfile = { id: 'cooler', name: 'Cooler', type: 'fan', rpmNominal: 1560, lineHz: 50 } // fr = 26 Hz

/** Flat envelope spectrum with a 6-harmonic comb at each given g. */
function envelope(...gs: number[]): Analysis['env'] {
  const n = 4096
  const f = new Float64Array(n).map((_, i) => i * DF)
  const S = new Float64Array(n).fill(1)
  for (const g of gs) for (let k = 1; k <= 6; k++) S[Math.round((k * g) / DF)] = 100
  return { f, S, df: DF, band: [2000, 5000], kurtosis: 5 }
}

function analysis(env: Analysis['env']): Analysis {
  const raw: Spectrum = { f: env.f, S: new Float64Array(env.f.length).fill(1), df: DF }
  return {
    fs: 48000,
    raw,
    env,
    speedHz: 26,
    speedConfidence: 'low',
    quality: { durationS: 10, clipped: false, rmsDbfs: -60 },
    features: { speedHz: 26, orders: [], recordedAt: '2026-01-01T00:00:00Z' },
  }
}

function baselineFiringAt(g: number): Features {
  return {
    speedHz: 26,
    orders: [],
    rotorComb: { g, comb: 150, fires: true },
    recordedAt: '2026-01-01T00:00:00Z',
  }
}

describe('rotor-blade-defect baseline exclusion (two-fan cooler)', () => {
  it('baseline firing at 26.9 Hz, current comb at 25.1 Hz: no finding', () => {
    const a = analysis(envelope(25.1))
    expect(rotorBladeDefect.detect(a, machine)).not.toBeNull() // fires without a baseline
    expect(rotorBladeDefect.detect(a, machine, baselineFiringAt(26.9))).toBeNull()
  })

  it('same baseline, current comb at 10.6 Hz (paper flag): finding at about 10.6 Hz', () => {
    const f = rotorBladeDefect.detect(analysis(envelope(10.6)), machine, baselineFiringAt(26.9))
    expect(f).not.toBeNull()
    expect(f!.evidence[0].freqHz).toBeGreaterThan(10.4)
    expect(f!.evidence[0].freqHz).toBeLessThan(10.8)
  })

  it('both patterns present: the baseline pattern is ignored and the new one is reported', () => {
    const f = rotorBladeDefect.detect(analysis(envelope(26.9, 10.6)), machine, baselineFiringAt(26.9))
    expect(f).not.toBeNull()
    expect(f!.evidence[0].freqHz).toBeLessThan(11)
  })

  it('excludes exactly 0.85..1.15 x g_b', () => {
    const gb = 26.9
    // 25.1 / 26.9 = 0.933: inside. 22.0 / 26.9 = 0.818: outside, so it is still reported.
    expect(rotorBladeDefect.detect(analysis(envelope(25.1)), machine, baselineFiringAt(gb))).toBeNull()
    expect(rotorBladeDefect.detect(analysis(envelope(22.0)), machine, baselineFiringAt(gb))).not.toBeNull()
  })

  it('a baseline that did not fire, or has no envelope data, excludes nothing', () => {
    const a = analysis(envelope(25.1))
    const notFired = { ...baselineFiringAt(26.9), rotorComb: { g: 26.9, comb: 25, fires: false } }
    expect(rotorBladeDefect.detect(a, machine, notFired)).not.toBeNull()
    const { rotorComb: _omit, ...noEnv } = baselineFiringAt(26.9)
    expect(rotorBladeDefect.detect(a, machine, noEnv)).not.toBeNull()
  })

  it('rotorCombSearch skips the excluded band and returns null when nothing is left', () => {
    const env = envelope(25.1)
    expect(rotorCombSearch(env, 26)!.fires).toBe(true)
    expect(rotorCombSearch(env, 26, [22, 30])!.fires).toBe(false)
    expect(rotorCombSearch(env, 26, [0, 1000])).toBeNull()
  })
})

describe('normal-pattern note', () => {
  it('is added when the rule fires without a baseline', () => {
    const d = diagnose(analysis(envelope(25.1)), machine, undefined, { isSample: false })
    expect(d.findings.map((f) => f.faultId)).toContain('rotor-blade-defect')
    expect(d.notes.map((n) => n.text)).toContain(ROTOR_NORMAL_PATTERN_NOTE)
    expect(ROTOR_NORMAL_PATTERN_NOTE).toBe(
      'If this machine is healthy, this may be its own normal once-per-revolution pattern: save a healthy fingerprint and listen again.',
    )
  })
  it('is not added when a baseline exists, or when nothing fires', () => {
    const withBase = diagnose(analysis(envelope(10.6)), machine, baselineFiringAt(26.9), { isSample: false })
    expect(withBase.findings.map((f) => f.faultId)).toContain('rotor-blade-defect')
    expect(withBase.notes.map((n) => n.text)).not.toContain(ROTOR_NORMAL_PATTERN_NOTE)
    const quiet = diagnose(analysis(envelope()), machine, undefined, { isSample: false })
    expect(quiet.notes.map((n) => n.text)).not.toContain(ROTOR_NORMAL_PATTERN_NOTE)
  })
})
