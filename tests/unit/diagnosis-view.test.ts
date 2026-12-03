import { describe, it, expect } from 'vitest'
import { HEALTH_LINE, envelopeChartRange, originTag, rawChartRange } from '../../src/pages/diagnosisView'
import type { Bearing } from '../../src/types'
import { bearingKinematics } from '../../src/dsp/kinematics'
import { xFor } from '../../src/components/EvidenceChart'

const b6205: Bearing = { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0 }

describe('diagnosis spirit lines', () => {
  it('uses the agreed wording', () => {
    expect(HEALTH_LINE.Silent).toBe('Silent. I hear nothing wrong in this machine.')
    expect(HEALTH_LINE.Whispering).toBe('Shh\u2026 the machine is whispering. Keep an eye on it.')
    expect(HEALTH_LINE.Wailing).toBe("It's wailing. Here's why.")
  })
})

describe('origin tag', () => {
  it('chooses by origin and the sample flag', () => {
    expect(originTag('sample', true)?.text).toBe('Simulated')
    expect(originTag('sample', false)).toEqual({ text: 'Real recording', kind: 'real' })
    expect(originTag('ghost', null)?.text).toBe('Simulated')
    expect(originTag('own', null)).toBeNull()
  })
})

describe('chart ranges', () => {
  it('raw range is clamped to 200..1500 Hz', () => {
    expect(rawChartRange(5)).toEqual([0, 200])
    expect(rawChartRange(24.17)[1]).toBeCloseTo(290.04, 1)
    expect(rawChartRange(500)).toEqual([0, 1500])
  })
  it('envelope range with a bearing is 4·BPFI capped at 900 Hz', () => {
    const bpfi = bearingKinematics(b6205, 24.17).BPFI
    expect(envelopeChartRange(24.17, b6205)).toEqual([0, 4 * bpfi])
    expect(envelopeChartRange(100, b6205)[1]).toBe(900)
  })
  it('envelope range without a bearing is 150..600 Hz', () => {
    expect(envelopeChartRange(5)).toEqual([0, 150])
    expect(envelopeChartRange(30)).toEqual([0, 240])
    expect(envelopeChartRange(200)).toEqual([0, 600])
  })
  it('linear axis accepts a 0 Hz lower bound', () => {
    expect(xFor(0, [0, 200], 100, 'linear')).toBe(0)
    expect(xFor(100, [0, 200], 100, 'linear')).toBe(50)
    expect(xFor(500, [0, 200], 100, 'linear')).toBe(100)
  })
})

