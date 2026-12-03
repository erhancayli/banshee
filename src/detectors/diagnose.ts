/**
 * Diagnosis: runs every registered detector, ranks the findings, derives the
 * health state and adds honesty notes. Pure: no DOM, React or Worker APIs.
 */
import type { Analysis, Features, Finding, MachineProfile } from '../types';
import { registry } from './registry';
import { rankFindings } from './rank';
import { getOrder, isStrong, nearHumLine } from '../dsp/shaft-rules';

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
      text: 'No healthy fingerprint saved yet. Save one while the machine is healthy so shaft faults can be judged.',
    });
  }
  if (a.speedConfidence === 'low') {
    notes.push({
      text: 'Speed confidence is low: the nameplate speed was used instead of a measured one.',
    });
  }
  if (nearHumLine(2 * a.speedHz, m.lineHz)) {
    notes.push({
      text: '2× the shaft speed sits on the mains hum line, so the 2× reading is unreliable.',
    });
  }
  if (baseline && found.length === 0 && overallLevelChanged(a, baseline)) {
    notes.push({ text: 'Overall level changed. Check phone placement.' });
  }
  return { findings, health, notes };
}
