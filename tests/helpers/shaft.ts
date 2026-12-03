/**
 * Shared helpers for the shaft-fault property tests (imbalance, misalignment,
 * mechanical-looseness). Keeps the fast suite fast: baselines are shared where possible.
 */
import { registry } from '../../src/detectors/registry';
import { rankFindings } from '../../src/detectors/rank';
import { analyze } from '../../src/dsp/analyze';
import { makeHealthy } from '../../src/ghosts/healthy';
import { mulberry32 } from '../../src/ghosts/prng';
import type { Analysis, Features, Finding, MachineProfile } from '../../src/types';

export const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
export const FS = 48000;
export const DURATION_S = 6;
/** Fast suite uses at most 10 healthy seeds per property; the full suite uses 50. */
export const HEALTHY_SEEDS = RUNS < 25 ? 10 : 50;
/** Validated shaft speed range (2-pole hum overlap above ~2900 rpm is a documented limitation). */
export const RPM_MIN = 600;
export const RPM_MAX = 2900;

/** Machine without bearing geometry, so bearing detectors stay out of shaft-ranking tests. */
export function motor(rpm: number): MachineProfile {
  return { id: 'shaft-test', name: 'Shaft test motor', type: 'motor', rpmNominal: rpm, lineHz: 50 };
}

export function analyzeSignal(x: Float32Array, m: MachineProfile): Analysis {
  return analyze(Float64Array.from(x), FS, m);
}

export function healthyBaseline(m: MachineProfile, seed: number, snrDb: number, gainDb = 0): Features {
  return analyzeSignal(makeHealthy(m, FS, DURATION_S, seed, { snrDb, gainDb }), m).features;
}

/** Findings of every registered detector, ranked (looseness first, "also possible" last). */
export function rankedFindings(a: Analysis, m: MachineProfile, baseline?: Features): Finding[] {
  const findings: Finding[] = [];
  for (const e of registry) {
    const f = e.detector.detect(a, m, baseline);
    if (f) findings.push(f);
  }
  return rankFindings(findings);
}

/**
 * Healthy machine re-recorded with a different noise seed, gain change up to ±6 dB and
 * independent ambient SNR (−5…10 dB) against a healthy baseline. Returns how many of
 * `HEALTHY_SEEDS` cases make detector `id` fire.
 */
export function healthyHits(id: string): { hits: number; details: string[] } {
  const entry = registry.find((e) => e.detector.id === id);
  if (!entry) throw new Error(`detector ${id} is not registered`);
  const details: string[] = [];
  for (let i = 0; i < HEALTHY_SEEDS; i++) {
    const rng = mulberry32(i + 1);
    const rpm = RPM_MIN + (RPM_MAX - RPM_MIN) * rng();
    const gainDb = -6 + 12 * rng();
    const snrA = -5 + 15 * rng();
    const snrB = -5 + 15 * rng();
    const m = motor(rpm);
    const baseline = healthyBaseline(m, 10_000 + i, snrA);
    const now = analyzeSignal(makeHealthy(m, FS, DURATION_S, 20_000 + i, { snrDb: snrB, gainDb }), m);
    if (entry.detector.detect(now, m, baseline)) {
      details.push(`case ${i}: rpm=${rpm.toFixed(0)} gain=${gainDb.toFixed(1)} snrA=${snrA.toFixed(1)} snrB=${snrB.toFixed(1)}`);
    }
  }
  return { hits: details.length, details };
}

/**
 * For every OTHER registered fault, its default ghost (and a shared healthy baseline of the same
 * machine) must not make detector `id` rank first. Returns the offending cases.
 */
export function otherGhostsRankingFirst(id: string): string[] {
  const offenders: string[] = [];
  const baselines = new Map<MachineProfile, Features>();
  for (const e of registry) {
    if (e.detector.id === id) continue;
    if (!baselines.has(e.profile)) {
      baselines.set(e.profile, analyzeSignal(makeHealthy(e.profile, FS, DURATION_S, 777, { snrDb: 10 }), e.profile).features);
    }
    const baseline = baselines.get(e.profile)!;
    for (let seed = 1; seed <= RUNS; seed++) {
      const a = analyzeSignal(e.ghost(seed, {}), e.profile);
      const ranked = rankedFindings(a, e.profile, baseline);
      if (ranked[0]?.faultId === id) offenders.push(`${e.detector.id} ghost seed=${seed}`);
    }
  }
  return offenders;
}
