import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { diagnose, healthOf } from '../../src/detectors/diagnose';
import type { Analysis, Features, Finding, MachineProfile, OrderFeature } from '../../src/types';

const machine: MachineProfile = {
  id: 'm1',
  name: 'Test motor',
  type: 'motor',
  rpmNominal: 1450,
  lineHz: 50,
  bearing: { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0 },
};

function orders(l1: number, l2: number, l3 = -45): OrderFeature[] {
  return [
    { k: 1, levelDb: l1, promDb: 20 },
    { k: 2, levelDb: l2, promDb: 20 },
    { k: 3, levelDb: l3, promDb: 20 },
  ];
}

function features(o: OrderFeature[], speedHz = 24.17, bearing?: Features['bearing']): Features {
  return { speedHz, orders: o, ...(bearing ? { bearing } : {}), recordedAt: '2024-01-01T00:00:00.000Z' };
}

function analysis(
  f: Features,
  opts: { speedConfidence?: 'high' | 'low'; outerScore?: number; df?: number } = {},
): Analysis {
  const spec = { f: Float64Array.from([0, 1, 2, 3]), S: Float64Array.from([0.1, 0.1, 0.1, 0.1]), df: opts.df ?? 1 };
  return {
    fs: 48000,
    raw: spec,
    env: { ...spec, band: [1000, 3000], kurtosis: 3 },
    speedHz: f.speedHz,
    speedConfidence: opts.speedConfidence ?? 'high',
    quality: { durationS: 10, clipped: false, rmsDbfs: -30 },
    features: f,
  };
}

const bearingFeatures = (outer: number): Features['bearing'] => ({
  threshold: 6,
  scores: { BPFO: { score: outer, fStar: 86.6 }, BPFI: { score: 0, fStar: 130.9 } },
});

const BASE = features(orders(-30, -40));

function finding(over: Partial<Finding>): Finding {
  return {
    faultId: 'x',
    name: 'X',
    family: 'shaft',
    score: 1,
    threshold: 1,
    confidence: 0.2,
    evidence: [],
    explanation: 'e',
    action: 'a',
    ...over,
  };
}

describe('diagnose health mapping', () => {
  it('Silent when nothing is found', () => {
    const d = diagnose(analysis(BASE), machine, BASE, { isSample: false });
    expect(d.findings).toEqual([]);
    expect(d.health).toBe('Silent');
  });

  it('Whispering for a watch-level finding (imbalance +8 dB)', () => {
    const d = diagnose(analysis(features(orders(-22, -40))), machine, BASE, { isSample: false });
    expect(d.findings.map((f) => f.faultId)).toContain('imbalance');
    expect(d.findings.find((f) => f.faultId === 'imbalance')?.severity).toBe('watch');
    expect(d.health).toBe('Whispering');
  });

  it('Wailing for an alarm finding (imbalance +14 dB)', () => {
    const d = diagnose(analysis(features(orders(-16, -40))), machine, BASE, { isSample: false });
    expect(d.findings.find((f) => f.faultId === 'imbalance')?.severity).toBe('alarm');
    expect(d.health).toBe('Wailing');
  });

  it('Wailing for a bearing finding with confidence >= 0.5, no baseline needed', () => {
    const d = diagnose(analysis(features(orders(-30, -40), 24.17, bearingFeatures(12))), machine, undefined, {
      isSample: true,
    });
    const f = d.findings.find((x) => x.faultId === 'bearing-outer-race');
    expect(f?.confidence).toBeGreaterThanOrEqual(0.5);
    expect(d.health).toBe('Wailing');
  });

  it('Whispering for a low-confidence bearing finding', () => {
    const d = diagnose(analysis(features(orders(-30, -40), 24.17, bearingFeatures(8))), machine, undefined, {
      isSample: true,
    });
    const f = d.findings.find((x) => x.faultId === 'bearing-outer-race');
    expect(f?.confidence).toBeLessThan(0.5);
    expect(d.health).toBe('Whispering');
  });
});

describe('healthOf rules', () => {
  it('bearing confidence >= 0.5 overrides a watch severity', () => {
    expect(healthOf([finding({ family: 'bearing', confidence: 0.5, severity: 'watch' })])).toBe('Wailing');
    expect(healthOf([finding({ family: 'bearing', confidence: 0.9 })])).toBe('Wailing');
  });

  it('bearing confidence below 0.5 with watch stays Whispering', () => {
    expect(healthOf([finding({ family: 'bearing', confidence: 0.49, severity: 'watch' })])).toBe('Whispering');
  });

  it('a shaft finding with high confidence does not trigger the bearing rule', () => {
    expect(healthOf([finding({ family: 'shaft', confidence: 1, severity: 'watch' })])).toBe('Whispering');
  });

  it('alarm severity gives Wailing, empty list gives Silent', () => {
    expect(healthOf([finding({ severity: 'alarm' })])).toBe('Wailing');
    expect(healthOf([])).toBe('Silent');
  });
});

describe('diagnose notes (Requirement 9)', () => {
  it('9.7 adds the fingerprint note for own machine without baseline', () => {
    const d = diagnose(analysis(BASE), machine, undefined, { isSample: false });
    expect(d.notes.map((n) => n.text)).toContain('No healthy fingerprint yet. Save one so I can judge shaft faults.');
  });

  it('9.8 adds no fingerprint note for a sample, and none when a baseline exists', () => {
    const sample = diagnose(analysis(BASE), machine, undefined, { isSample: true });
    expect(sample.notes.some((n) => /fingerprint/i.test(n.text))).toBe(false);
    const own = diagnose(analysis(BASE), machine, BASE, { isSample: false });
    expect(own.notes.some((n) => /fingerprint/i.test(n.text))).toBe(false);
  });

  it('9.9 adds the nameplate note when speed confidence is low only', () => {
    const low = diagnose(analysis(BASE, { speedConfidence: 'low' }), machine, BASE, { isSample: false });
    expect(low.notes.some((n) => /nameplate/i.test(n.text))).toBe(true);
    const high = diagnose(analysis(BASE), machine, BASE, { isSample: false });
    expect(high.notes.some((n) => /nameplate/i.test(n.text))).toBe(false);
  });

  it('9.10 adds the mains-hum note when 2x sits on a hum line', () => {
    const onHum = features(orders(-30, -40), 50);
    const d = diagnose(analysis(onHum), machine, BASE, { isSample: false });
    expect(d.notes.some((n) => /mains hum/i.test(n.text))).toBe(true);
    const off = diagnose(analysis(BASE), machine, BASE, { isSample: false });
    expect(off.notes.some((n) => /mains hum/i.test(n.text))).toBe(false);

    // Tolerance is 1.5 bins of raw.df: 2x = 101.2 Hz is 1.2 Hz from the 100 Hz line.
    const near = features(orders(-30, -40), 50.6);
    const wide = diagnose(analysis(near, { df: 1 }), machine, BASE, { isSample: false });
    expect(wide.notes.some((n) => /mains hum/i.test(n.text))).toBe(true);
    const fine = diagnose(analysis(near, { df: 0.5 }), machine, BASE, { isSample: false });
    expect(fine.notes.some((n) => /mains hum/i.test(n.text))).toBe(false);
  });

  it('9.11 adds the level-change note when all tonal orders moved together by more than 6 dB', () => {
    const louder = features(orders(-20, -30, -35));
    const d = diagnose(analysis(louder), machine, features(orders(-30, -40, -45)), { isSample: false });
    expect(d.findings).toEqual([]);
    expect(d.notes.some((n) => /overall level changed/i.test(n.text) && /placement/i.test(n.text))).toBe(true);
  });

  it('9.11 adds no level-change note for a 4 dB shift, or without a baseline', () => {
    const slight = features(orders(-26, -36, -41));
    const d = diagnose(analysis(slight), machine, features(orders(-30, -40, -45)), { isSample: false });
    expect(d.notes.some((n) => /overall level/i.test(n.text))).toBe(false);
    const none = diagnose(analysis(features(orders(-20, -30, -35))), machine, undefined, { isSample: false });
    expect(none.notes.some((n) => /overall level/i.test(n.text))).toBe(false);
  });
});

describe('diagnose purity (Requirement 9.14)', () => {
  const src = readFileSync('src/detectors/diagnose.ts', 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

  it('imports only the allowed local modules', () => {
    const specs = [...code.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
    expect(specs.length).toBeGreaterThan(0);
    const allowed = ['../types', './registry', './rank', '../dsp/shaft-rules'];
    for (const s of specs) expect(allowed).toContain(s);
  });

  it('uses no DOM, React or Worker API', () => {
    expect(code).not.toMatch(/\b(document|window|navigator|localStorage|postMessage|importScripts)\b/);
    expect(code).not.toMatch(/\b(Worker|AudioContext|HTMLElement)\b/);
    expect(code).not.toMatch(/react/i);
  });
});
