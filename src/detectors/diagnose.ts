/**
 * Diagnosis: runs every registered detector, ranks the findings, derives the
 * health state and adds honesty notes. Pure: no DOM, React or Worker APIs.
 */
import type { Analysis, Features, Finding, MachineProfile } from '../types';
import { registry } from './registry';
import { rankFindings } from './rank';
import { getOrder, isStrong, nearHumLine, speedsAgree } from '../dsp/shaft-rules';

export type HealthState = 'Silent' | 'Whispering' | 'Wailing';

export interface DiagnosisNote {
  text: string;
}

export interface Diagnosis {
  findings: Finding[];
  health: HealthState;
  notes: DiagnosisNote[];
}

export function healthOf(findings: Finding[]): HealthState {
  if (findings.some((f) => f.severity === 'alarm')) return 'Wailing';
  if (findings.some((f) => f.family === 'bearing' && f.confidence >= 0.5)) return 'Wailing';
  if (findings.length > 0) return 'Whispering';
  return 'Silent';
}

export const ROTOR_NORMAL_PATTERN_NOTE =
  'If this machine is healthy, this may be its own normal once-per-revolution pattern: save a healthy fingerprint and listen again.';
export const SPEED_MISMATCH_NOTE =
  'The speed differs from the healthy fingerprint, so I skipped the shaft comparison. Record at the same speed as the fingerprint.';
const LEVEL_CHANGE_DB = 6;

function overallLevelChanged(a: Analysis, baseline: Features): boolean {
  const strongDeltas: number[] = [];
  for (const o of a.features.orders) {
    if (!isStrong(a.features.orders, o.k)) continue;
    const cur = getOrder(a.features.orders, o.k);
    const base = getOrder(baseline.orders, o.k);
    if (!cur || !base) continue;
    strongDeltas.push(cur.levelDb - base.levelDb);
  }
  return strongDeltas.length > 0 && strongDeltas.every((d) => Math.abs(d) > LEVEL_CHANGE_DB);
}

export function diagnose(
  a: Analysis,
  m: MachineProfile,
  baseline: Features | undefined,
  opts: { isSample: boolean },
): Diagnosis {
  const found: Finding[] = [];
  for (const r of registry) {
    const f = r.detector.detect(a, m, baseline);
    if (f !== null) found.push(f);
  }
  const findings = rankFindings(found);
  const health = healthOf(found);

  const notes: DiagnosisNote[] = [];
  if (!baseline && !opts.isSample) {
    notes.push({
      text: 'No healthy fingerprint yet. Save one so I can judge shaft faults.',
    });
  }
  if (a.speedConfidence === 'low') {
    notes.push({
      text: 'Speed confidence is low: the nameplate speed was used instead of a measured one.',
    });
  }
  if (nearHumLine(2 * a.speedHz, m.lineHz, 1.5 * a.raw.df)) {
    notes.push({
      text: '2× the shaft speed sits on the mains hum line, so the 2× reading is unreliable.',
    });
  }
  const speedMismatch = baseline !== undefined && !speedsAgree(a.speedHz, baseline.speedHz);
  if (speedMismatch) notes.push({ text: SPEED_MISMATCH_NOTE });
  if (baseline && !speedMismatch && found.length === 0 && overallLevelChanged(a, baseline)) {
    notes.push({ text: 'Overall level changed. Check phone placement.' });
  }
  if (!baseline && found.some((f) => f.faultId === 'rotor-blade-defect')) {
    notes.push({ text: ROTOR_NORMAL_PATTERN_NOTE });
  }
  return { findings, health, notes };
}
