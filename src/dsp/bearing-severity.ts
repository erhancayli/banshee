/**
 * Severity rule shared by the bearing detectors (engineer decision).
 *
 * Without a baseline: confidence >= 0.5 (score >= threshold + 5 dB) -> alarm, otherwise watch.
 * With a baseline that has bearing scores: growth = score - baselineScore;
 *   growth >= alarmDb -> alarm, growth >= watchDb -> watch.
 * The more severe of the two results is returned.
 */
export type Severity = 'watch' | 'alarm';

export function bearingSeverity(
  score: number,
  threshold: number,
  baselineScore: number | undefined,
  watchDb = 6,
  alarmDb = 10,
): Severity {
  const confidence = Math.min(1, Math.max(0, (score - threshold) / 10));
  const rank = { none: 0, watch: 1, alarm: 2 } as const;
  const fromConfidence: keyof typeof rank = confidence >= 0.5 ? 'alarm' : 'watch';
  let fromGrowth: keyof typeof rank = 'none';
  if (baselineScore !== undefined && Number.isFinite(baselineScore)) {
    const growth = score - baselineScore;
    if (growth >= alarmDb) fromGrowth = 'alarm';
    else if (growth >= watchDb) fromGrowth = 'watch';
  }
  // The more severe of the two results wins.
  return rank[fromGrowth] > rank[fromConfidence] ? (fromGrowth as Severity) : (fromConfidence as Severity);
}
