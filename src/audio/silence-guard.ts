/** True-silence guard: a recording whose peak |x| is below 1e-6 means the microphone sent nothing. No DOM. */

export const SILENCE_PEAK = 1e-6

export const SILENT_MIC_MESSAGE =
  'My ears are blocked: the microphone sent only silence. Close other apps that use the microphone and try again, or upload a Voice Memo.'

export function peakAbs(samples: ArrayLike<number>): number {
  let p = 0
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i])
    if (v > p) p = v
  }
  return p
}

/** Empty, all-zero and NaN-only buffers are silent. */
export function isSilentSamples(samples: ArrayLike<number>): boolean {
  return samples.length === 0 || !(peakAbs(samples) >= SILENCE_PEAK)
}
