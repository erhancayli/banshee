import { describe, expect, it } from 'vitest'
import { MIN_RMS_DBFS, qualityProblem } from '../../src/pages/diagnosisQuality'

const ok = { durationS: 10, clipped: false }

describe('qualityProblem quiet gate', () => {
  it('uses -85 dBFS', () => {
    expect(MIN_RMS_DBFS).toBe(-85)
  })
  it('accepts raw iPhone levels (-67.1 dBFS measured on a running fan)', () => {
    expect(qualityProblem({ ...ok, rmsDbfs: -67.1 })).toBeNull()
    expect(qualityProblem({ ...ok, rmsDbfs: -70 })).toBeNull()
    expect(qualityProblem({ ...ok, rmsDbfs: -50 })).toBeNull()
  })
  it('rejects below -85 dBFS and non-finite levels', () => {
    expect(qualityProblem({ ...ok, rmsDbfs: -85 })).toBeNull()
    expect(qualityProblem({ ...ok, rmsDbfs: -85.1 })).toBe('quiet')
    expect(qualityProblem({ ...ok, rmsDbfs: -Infinity })).toBe('quiet')
    expect(qualityProblem({ ...ok, rmsDbfs: NaN })).toBe('quiet')
  })
  it('still reports short and clipped first', () => {
    expect(qualityProblem({ durationS: 5, clipped: false, rmsDbfs: -90 })).toBe('short')
    expect(qualityProblem({ durationS: 10, clipped: true, rmsDbfs: -90 })).toBe('clipped')
  })
})
