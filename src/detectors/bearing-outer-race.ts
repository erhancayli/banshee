/**
 * src/detectors/bearing-outer-race.ts
 * Detector for grimoire page `bearing-outer-race`.
 *
 * Rule: searchScore(envelope, BPFO) > CFAR threshold AND BPFO is the best bearing
 * candidate (score >= BPFI score). Scores and threshold come from `analyze`
 * (tech.md steps 6 and 9). No baseline needed.
 */
import type { Analysis, Detector, Evidence, Finding, MachineProfile, Features } from '../types';
import { prom } from '../dsp/prominence';
import { bearingSeverity } from '../dsp/bearing-severity';

const EXPLANATION =
  'A fast, regular ticking at the outer race defect frequency (BPFO) is hidden under the machine noise, ' +
  'like a tiny hammer striking a bell: a ball is rolling over a damaged spot on the outer ring.';

const ACTION =
  'Check lubrication (amount, condition, contamination); do not over-grease. ' +
  'Look for root causes: misalignment, imbalance, overload. ' +
  'Plan the bearing replacement at the next planned stop and re-check weekly until then. ' +
  'On a critical machine, have a specialist confirm the diagnosis.';

export const bearingOuterRace: Detector = {
  id: 'bearing-outer-race',
  family: 'bearing',
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null {
    // Without bearing geometry, bearing checks are disabled for this machine.
    if (!m.bearing) return null;
    const b = a.features.bearing;
    if (!b) return null;

    const own = b.scores.BPFO;
    const other = b.scores.BPFI;
    if (!(own.score > b.threshold)) return null;
    if (own.score < other.score) return null; // inner race is the better candidate

    const confidence = Math.min(1, Math.max(0, (own.score - b.threshold) / 10));
    if (!(confidence > 0)) return null; // never report a finding with confidence 0

    const severity = bearingSeverity(own.score, b.threshold, baseline?.bearing?.scores.BPFO.score);
    const baseScore = baseline?.bearing?.scores.BPFO.score;

    const evidence: Evidence[] = [1, 2, 3].map((h) => ({
      label: h === 1 ? 'BPFO' : `${h}× BPFO`,
      freqHz: h * own.fStar,
      promDb: prom(a.env.f, a.env.S, h * own.fStar),
      ...(h === 1 && baseScore !== undefined ? { deltaDb: own.score - baseScore } : {}),
    }));

    return {
      faultId: 'bearing-outer-race',
      name: 'Rolling bearing — outer race defect',
      family: 'bearing',
      score: own.score,
      threshold: b.threshold,
      confidence,
      severity,
      evidence,
      explanation:
        `${EXPLANATION} Envelope peak at ${own.fStar.toFixed(1)} Hz, ` +
        `${evidence[0].promDb.toFixed(0)} dB above the noise floor.`,
      action: ACTION,
    };
  },
};
