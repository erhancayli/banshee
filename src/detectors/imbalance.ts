/**
 * src/detectors/imbalance.ts
 * Detector for grimoire page `imbalance`.
 *
 * Rule: P_1 >= 10 dB AND d12 >= watch_db, where
 * d12 = (L_1 − L_2) − (L_1b − L_2b) (1× grew relative to 2× since the baseline).
 * Severity: watch when d12 >= watch_db, alarm when d12 >= alarm_db.
 * Needs a baseline: returns null without one.
 */
import type { Analysis, Detector, Evidence, Features, Finding, MachineProfile } from '../types';
import { d12, getOrder, nearHumLine, rampConfidence, speedsAgree } from '../dsp/shaft-rules';

const WATCH_DB = 6;
const ALARM_DB = 10;
const MIN_PROM_DB = 10;

export const imbalance: Detector = {
  id: 'imbalance',
  family: 'shaft',
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null {
    if (!baseline) return null;
    if (!speedsAgree(a.speedHz, baseline.speedHz)) return null;
    const orders = a.features.orders;
    const o1 = getOrder(orders, 1);
    const o2 = getOrder(orders, 2);
    if (!o1 || !o2 || o1.promDb < MIN_PROM_DB) return null;

    const d = d12(orders, baseline.orders);
    if (d === undefined || d < WATCH_DB) return null;
    const confidence = rampConfidence(d, WATCH_DB, ALARM_DB);
    if (!(confidence > 0)) return null; // never report a finding with confidence 0

    const fr = a.speedHz;
    const humNote = nearHumLine(2 * fr, m.lineHz)
      ? ' Note: 2× sits on the mains hum here, so the 1×/2× comparison is unreliable. Treat this result with caution.'
      : '';

    const evidence: Evidence[] = [
      { label: '1×', freqHz: fr, promDb: o1.promDb, deltaDb: d },
      { label: '2×', freqHz: 2 * fr, promDb: o2.promDb },
    ];

    return {
      faultId: 'imbalance',
      name: 'Imbalance (unbalance)',
      family: 'shaft',
      score: d,
      threshold: WATCH_DB,
      confidence,
      severity: d >= ALARM_DB ? 'alarm' : 'watch',
      evidence,
      explanation:
        'A strong, steady hum at exactly the running speed (1×) has grown much more than anything else ' +
        `since the healthy fingerprint: 1× is ${d.toFixed(0)} dB stronger relative to 2×. ` +
        'Typical causes are build-up on a rotor, a lost balance weight or a bent shaft. ' +
        `Misalignment and looseness can also raise 1×.${humNote}`,
      action:
        'Stop safely and look for build-up, damage or missing parts on the rotor; clean it. ' +
        'Check that couplings, pulleys and fans are tight and centered. ' +
        'If it persists, have the rotor field-balanced, then re-record and save a new healthy fingerprint. ' +
        'On a critical machine, have a specialist confirm the diagnosis.',
    };
  },
};
