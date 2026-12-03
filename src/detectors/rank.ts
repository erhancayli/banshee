/**
 * Ranking of findings from several detectors.
 *
 * - Mechanical looseness, when it fires, ranks first. Imbalance and misalignment
 *   findings are then kept but flagged `alsoPossible` and listed after it.
 * - Everything else: severity (alarm > watch > none), then confidence, then score.
 */
import type { Finding } from '../types';

const LOOSENESS_ID = 'mechanical-looseness';
const SECONDARY_IDS = new Set(['imbalance', 'misalignment']);

function severityRank(f: Finding): number {
  return f.severity === 'alarm' ? 2 : f.severity === 'watch' ? 1 : 0;
}

function byStrength(a: Finding, b: Finding): number {
  return severityRank(b) - severityRank(a) || b.confidence - a.confidence || b.score - a.score;
}

export function rankFindings(findings: Finding[]): Finding[] {
  const looseness = findings.filter((f) => f.faultId === LOOSENESS_ID);
  if (looseness.length === 0) return [...findings].sort(byStrength);

  const secondary = findings
    .filter((f) => SECONDARY_IDS.has(f.faultId))
    .map((f) => ({ ...f, alsoPossible: true }))
    .sort(byStrength);
  const rest = findings
    .filter((f) => f.faultId !== LOOSENESS_ID && !SECONDARY_IDS.has(f.faultId))
    .sort(byStrength);
  return [...looseness.sort(byStrength), ...rest, ...secondary];
}
