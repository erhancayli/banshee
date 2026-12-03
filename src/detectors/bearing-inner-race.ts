/**
 * src/detectors/bearing-inner-race.ts
 * Detector for grimoire page `bearing-inner-race`.
 *
 * Rule: searchScore(envelope, BPFI) > CFAR threshold AND BPFI is the best bearing
 * candidate (strictly better than BPFO; a tie goes to the outer race detector).
 * Sidebands at BPFI ± fr with prom >= 6 dB are reported as extra evidence.
 * Severity: see bearingSeverity (confidence, and growth vs baseline when available).
 */
import type { Analysis, Detector, Evidence, Finding, MachineProfile, Features } from '../types';
import { prom } from '../dsp/prominence';
import { bearingSeverity } from '../dsp/bearing-severity';

const EXPLANATION =
  'Regular ticking at the inner race defect frequency (BPFI) is hidden under the machine noise. ' +
  'Its loudness rises and falls once per revolution because the damaged spot on the rotating inner ring ' +
  'moves in and out of the loaded zone.';

const ACTION =
  'Check lubrication and look for root causes (misalignment, imbalance, overload). ' +
  'Plan the bearing replacement at the next planned stop and re-check weekly until then. ' +
  'On a critical machine, have a specialist confirm the diagnosis and plan the replacement soon.';

const SIDEBAND_MIN_PROM_DB = 6;

export const bearingInnerRace: Detector = {
  id: 'bearing-inner-race',
  family: 'bearing',
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null {
    // Without bearing geometry, bearing checks are disabled for this machine.
    if (!m.bearing) return null;
    const b = a.features.bearing;
    if (!b) return null;

    const own = b.scores.BPFI;
    const other = b.scores.BPFO;
    if (!(own.score > b.threshold)) return null;
    if (other.score >= own.score) return null; // outer race is the better (or equal) candidate

    const confidence = Math.min(1, Math.max(0, (own.score - b.threshold) / 10));
    if (!(confidence > 0)) return null; // never report a finding with confidence 0
    const baseScore = baseline?.bearing?.scores.BPFI.score;
    const severity = bearingSeverity(own.score, b.threshold, baseScore);

    const evidence: Evidence[] = [1, 2, 3].map((h) => ({
      label: h === 1 ? 'BPFI' : `${h}× BPFI`,
      freqHz: h * own.fStar,
      promDb: prom(a.env.f, a.env.S, h * own.fStar),
      ...(h === 1 && baseScore !== undefined ? { deltaDb: own.score - baseScore } : {}),
    }));

    const fr = a.speedHz;
    const sidebands: Evidence[] = [];
    for (const [sign, label] of [[-1, 'BPFI − 1×'], [1, 'BPFI + 1×']] as const) {
      const freqHz = own.fStar + sign * fr;
      const promDb = prom(a.env.f, a.env.S, freqHz);
      if (promDb >= SIDEBAND_MIN_PROM_DB) sidebands.push({ label, freqHz, promDb });
    }
    evidence.push(...sidebands);

    const sidebandNote =
      sidebands.length > 0
        ? ` Sidebands spaced by the running speed (${fr.toFixed(1)} Hz) confirm the inner ring.`
        : '';

    return {
      faultId: 'bearing-inner-race',
      name: 'Rolling bearing — inner race defect',
      family: 'bearing',
      score: own.score,
      threshold: b.threshold,
      confidence,
      severity,
      evidence,
      explanation:
        `${EXPLANATION} Envelope peak at ${own.fStar.toFixed(1)} Hz, ` +
        `${evidence[0].promDb.toFixed(0)} dB above the noise floor.${sidebandNote}`,
      action: ACTION,
    };
  },
};
