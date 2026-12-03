import { describe, it, expect } from 'vitest'
import {
  clampSettings,
  ghostFaultIds,
  makeGhostSignal,
  recipeOptions,
  RPM_MAX,
  RPM_MIN,
  SNR_MAX,
  SNR_MIN,
} from '../../src/ghostlab/mapping'

describe('Ghost Lab mapping', () => {
  it('clamps rpm, SNR and severity at the bounds', () => {
    const lo = clampSettings({ faultId: 'imbalance', rpm: 100, snrDb: -50, severity: -1 })
    expect(lo).toMatchObject({ rpm: RPM_MIN, snrDb: SNR_MIN, severity: 0 })
    const hi = clampSettings({ faultId: 'imbalance', rpm: 9000, snrDb: 50, severity: 5 })
    expect(hi).toMatchObject({ rpm: RPM_MAX, snrDb: SNR_MAX, severity: 1 })
    const nan = clampSettings({ faultId: 'imbalance', rpm: NaN, snrDb: NaN, severity: NaN })
    expect(nan).toMatchObject({ rpm: RPM_MIN, snrDb: SNR_MIN, severity: 0 })
  })

  it('gives identical signals for equal inputs', () => {
    const c = { faultId: 'bearing-outer-race', rpm: 1450, snrDb: 0, severity: 0.5 }
    const a = makeGhostSignal(c)
    const b = makeGhostSignal({ ...c })
    expect(a).not.toBeNull()
    expect(Array.from(a!.samples.subarray(0, 2000))).toEqual(Array.from(b!.samples.subarray(0, 2000)))
  })

  it('passes only supported options per fault', () => {
    const base = ['speedRpm', 'snrDb', 'durationS', 'fs']
    for (const faultId of ghostFaultIds()) {
      const keys = Object.keys(recipeOptions(clampSettings({ faultId, rpm: 1450, snrDb: 0, severity: 0.5 }))).sort()
      const withAmp = faultId === 'imbalance' || faultId === 'misalignment'
      expect(keys).toEqual((withAmp ? [...base, 'amplitude'] : base).sort())
    }
  })

  it('lists rotor-blade-defect and keeps the rpm slider at 600-2900', () => {
    expect(ghostFaultIds()).toContain('rotor-blade-defect')
    expect([RPM_MIN, RPM_MAX]).toEqual([600, 2900])
  })
  it('returns null for an unknown fault', () => {
    expect(makeGhostSignal({ faultId: 'nope', rpm: 1450, snrDb: 0, severity: 0.5 })).toBeNull()
  })
})
