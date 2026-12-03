/**
 * src/detectors/rotor-blade-defect.ts
 * Detector for grimoire page `rotor-blade-defect`.
 *
 * Searches g in [0.3*fr, 1.15*fr] (fr = nameplate speed) for a once-per-revolution comb on the
 * envelope spectrum (see dsp/rotor-comb). Works without a baseline. If the baseline already
 * shows the same comb (its g* within 3 % of ours) the detector stays silent; baselines without
 * envelope-comb data skip that check.
 */
import type { Analysis, Detector, Evidence, Features, Finding, MachineProfile } from '../types';
import { COMB_HARMONICS, COMB_MIN, ODD_ALARM_DB, rotorCombSearch } from '../dsp/rotor-comb';

const BASELINE_G_TOLERANCE = 0.03;
const CONFIDENCE_SPAN = 60;

export const rotorBladeDefect: Detector = {
  id: 'rotor-blade-defect',
  family: 'flow',
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null {
    const res = rotorCombSearch(a.env, m.rpmNominal / 60);
    if (!res || !res.fires) return null;

    const bc = baseline?.rotorComb;
    if (bc && bc.fires && Math.abs(bc.g - res.g) <= BASELINE_G_TOLERANCE * res.g) return null;

    const severity = res.meanOddProm >= ODD_ALARM_DB ? 'alarm' : 'watch';
    const evidence: Evidence[] = [];
    for (let k = 1; k <= COMB_HARMONICS; k++) {
      evidence.push({
        label: k === 1 ? '1× rotor (g*)' : `${k}× g*`,
        freqHz: k * res.g,
        promDb: res.proms[k - 1],
      });
    }
    const rpm = res.g * 60;
    return {
      faultId: 'rotor-blade-defect',
      name: 'Rotor or blade defect (once-per-revolution disturbance)',
      family: 'flow',
      score: res.comb,
      threshold: COMB_MIN,
      confidence: Math.min(1, Math.max(0, (res.comb - COMB_MIN) / CONFIDENCE_SPAN)),
      severity,
      evidence,
      explanation:
        `The loudness of the high-frequency noise rises and falls ${res.g.toFixed(1)} times per second ` +
        `(about ${rpm.toFixed(0)} rpm), with a comb of peaks at its multiples, odd ones included. ` +
        'One point of the rotor differs from the rest: something stuck on a blade or impeller, a cracked or bent ' +
        'blade, or a light rub. A defect can slow a small fan well below its nameplate speed. ' +
        'Mechanical looseness can show a similar comb in the raw spectrum; if both appear, check both.',
      action:
        'Stop the machine safely and lock it out. Look for anything stuck on the blades or impeller ' +
        '(tape, rags, dirt build-up) and remove it. Check every blade for cracks, bends or missing pieces; ' +
        'never run a damaged rotor. Turn it by hand and check guard and housing clearance for rubbing. ' +
        'Re-record; if the comb is gone, save a new healthy fingerprint. ' +
        (severity === 'alarm' ? 'Do all of this now. ' : 'At the latest, do the first two checks at the next stop. ') +
        'On a critical machine, have a specialist confirm the diagnosis.',
    };
  },
};
