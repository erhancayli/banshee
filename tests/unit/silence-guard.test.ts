import { describe, expect, it } from 'vitest'
import { SILENCE_PEAK, SILENT_MIC_MESSAGE, isSilentSamples, peakAbs } from '../../src/audio/silence-guard'

describe('true-silence guard', () => {
  it('peakAbs finds the largest magnitude', () => {
    expect(peakAbs(new Float32Array([0.1, -0.5, 0.2]))).toBeCloseTo(0.5, 6)
    expect(peakAbs(new Float32Array(0))).toBe(0)
  })
  it('empty and all-zero buffers are silent', () => {
    expect(isSilentSamples(new Float32Array(0))).toBe(true)
    expect(isSilentSamples(new Float32Array(480000))).toBe(true)
  })
  it('a peak just below 1e-6 is silent, at 1e-6 it is not', () => {
    const below = new Float32Array(1000)
    below[10] = SILENCE_PEAK * 0.9
    expect(isSilentSamples(below)).toBe(true)
    const at = new Float32Array(1000)
    at[10] = -SILENCE_PEAK * 1.01
    expect(isSilentSamples(at)).toBe(false)
  })
  it('a very quiet real recording (-90 dBFS peak) is not silent', () => {
    const x = new Float32Array(1000)
    x[5] = Math.pow(10, -90 / 20)
    expect(isSilentSamples(x)).toBe(false)
  })
  it('uses the agreed message', () => {
    expect(SILENT_MIC_MESSAGE).toBe(
      'My ears are blocked: the microphone sent only silence. Close other apps that use the microphone and try again, or upload a Voice Memo.',
    )
  })
})
