/**
 * src/detectors/misalignment.ts
 * Detector for grimoire page `misalignment`.
 *
 * Rule: P_2 >= 10 dB AND −d12 >= watch_db AND L_2 >= L_1 − 6 dB, where
 * d12 = (L_1 − L_2) − (L_1b − L_2b), so −d12 is how much 2× grew relative to 1×.
 * Severity: watch when −d12 >= watch_db, alarm when −d12 >= alarm_db.
 * Needs a baseline: returns null without one.
 */
import type { Analysis, Detector, Evidence, Features, Finding, MachineProfile } from '../types';
import { d12, getOrder, nearHumLine, rampConfidence, speedsAgree } from '../dsp/shaft-rules';

const WATCH_DB = 6;
const ALARM_DB = 10;
const MIN_PROM_DB = 10;
const MAX_BELOW_L1_DB = 6;

export const misalignment: Detector = {
  id: 'misalignment',
  family: 'shaft',
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null {
    if (!baseline) return null;
    if (!speedsAgree(a.speedHz, baseline.speedHz)) return null;
    const orders = a.features.orders;
    const o1 = getOrder(orders, 1);
    const o2 = getOrder(orders, 2);
    const o3 = getOrder(orders, 3);
    if (!o1 || !o2 || o2.promDb < MIN_PROM_DB) return null;
    if (o2.levelDb < o1.levelDb - MAX_BELOW_L1_DB) return null;

    const d = d12(orders, baseline.orders);
    if (d === undefined) return null;
    const growth = -d; // how much 2× grew relative to 1×
    if (growth < WATCH_DB) return null;
    const confidence = rampConfidence(growth, WATCH_DB, ALARM_DB);
    if (!(confidence > 0)) return null; // never report a finding with confidence 0

    const fr = a.speedHz;
    const notes: string[] = [];
    if (nearHumLine(2 * fr, m.lineHz)) {
      notes.push(
        '2× sits on the mains hum, which adds a constant level to it and makes misalignment less sensitive on this machine.',
      );
    }
    if (m.blades === 2) {
      notes.push('This machine has 2 blades/vanes, so blade pass also falls on 2×: that could be the cause instead.');
    }

    const evidence: Evidence[] = [
      { label: '2×', freqHz: 2 * fr, promDb: o2.promDb, deltaDb: growth },
      { label: '1×', freqHz: fr, promDb: o1.promDb },
    ];
    if (o3) evidence.push({ label: '3×', freqHz: 3 * fr, promDb: o3.promDb });

    return {
      faultId: 'misalignment',
      name: 'Shaft misalignment',
      family: 'shaft',
      score: growth,
      threshold: WATCH_DB,
      confidence,
      severity: growth >= ALARM_DB ? 'alarm' : 'watch',
      evidence,
      explanation:
        'A strong component at twice the running speed (2×) has grown since the healthy fingerprint: ' +
        `2× is ${growth.toFixed(0)} dB stronger relative to 1× and is now at least half as strong as 1×. ` +
        'Typical causes are a worn coupling, soft foot or shafts that are not on the same axis.' +
        (notes.length ? ' ' + notes.join(' ') : ''),
      action:
        'Check the coupling for wear, cracks or missing elements. ' +
        'Check for soft foot and loose hold-down bolts. ' +
        'Re-align the shafts (laser alignment if available), then re-record and save a new healthy fingerprint. ' +
        'On a critical machine, have a specialist confirm the diagnosis.',
    };
  },
};
