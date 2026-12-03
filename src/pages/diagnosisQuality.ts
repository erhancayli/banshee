import type { Analysis } from '../types'
import type { QualityProblem } from '../components/QualityMessage'

/**
 * src/dsp/quality.ts exports only `qualityGates` (it computes `clipped` itself and exports no
 * threshold constants), so the two remaining limits from tech.md live here, once.
 */
export const MIN_DURATION_S = 8
export const MIN_RMS_DBFS = -60

/** First problem in the order too short, clipped, too quiet; null when the recording is usable. */
export function qualityProblem(q: Analysis['quality']): QualityProblem | null {
  if (!(q.durationS >= MIN_DURATION_S)) return 'short'
  if (q.clipped) return 'clipped'
  if (!(q.rmsDbfs >= MIN_RMS_DBFS)) return 'quiet'
  return null
}
