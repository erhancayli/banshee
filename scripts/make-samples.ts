/**
 * scripts/make-samples.ts
 * Writes simulated demo WAVs (10 s, 48 kHz, mono, 16-bit PCM) to public/samples/
 * and merges them into samples.json. Real recordings are never touched.
 * The three shaft samples (healthy, imbalanced, misaligned) include background noise (SNR 10 dB).
 * Run with: npm run samples
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeBearingFault, makeHealthy, makeImbalance, makeMisalignment } from '../src/ghosts/index';
import type { Bearing, MachineProfile } from '../src/types';

const FS = 48000;
const DURATION_S = 10;
const OUT_DIR = join('public', 'samples');

export const PRESET_6205: Bearing = {
  n: 9,
  dMm: 7.94,
  DMm: 39.04,
  phiDeg: 0,
  label: '6205 (CWRU test-rig geometry)',
};

export const MOTOR_PROFILE: MachineProfile = {
  id: 'ghost-motor',
  name: 'Ghost motor (simulated)',
  type: 'motor',
  rpmNominal: 1450,
  lineHz: 50,
  bearing: PRESET_6205,
};

const REAL_PROFILE: MachineProfile = {
  id: 'laptop-cooler',
  name: 'Laptop cooler fan (real)',
  type: 'fan',
  rpmNominal: 1430,
  lineHz: 50,
};

interface ManifestEntry {
  file: string;
  title: string;
  machineProfile: MachineProfile;
  isBaseline: boolean;
  baseline: string | null;
  simulated: boolean;
}

const REAL_ENTRIES: ManifestEntry[] = [
  {
    file: 'fan-healthy.wav',
    title: 'Laptop-cooler fan, healthy — real iPhone recording',
    machineProfile: REAL_PROFILE,
    isBaseline: true,
    baseline: null,
    simulated: false,
  },
  {
    file: 'fan-paper-flag.wav',
    title: 'Same fan with a paper flag on one blade — real iPhone recording',
    machineProfile: REAL_PROFILE,
    isBaseline: false,
    baseline: 'fan-healthy.wav',
    simulated: false,
  },
];

function encodeWav(samples: Float32Array, fs: number): Buffer {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(fs, 24);
  buf.writeUInt32LE(fs * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

function readExistingRealEntries(path: string): ManifestEntry[] {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is ManifestEntry =>
        typeof e === 'object' && e !== null && (e as { simulated?: unknown }).simulated === false,
    );
  } catch {
    return [];
  }
}

mkdirSync(OUT_DIR, { recursive: true });

const simulated: { entry: ManifestEntry; samples: Float32Array }[] = [
  {
    entry: {
      file: 'outer-race.wav',
      title: 'Outer race defect, 6205 at 1450 rpm — SIMULATED',
      machineProfile: MOTOR_PROFILE,
      isBaseline: false,
      baseline: null,
      simulated: true,
    },
    samples: makeBearingFault(MOTOR_PROFILE, FS, DURATION_S, 1, 'BPFO', 3500, 0),
  },
  {
    entry: {
      file: 'inner-race.wav',
      title: 'Inner race defect, 6205 at 1450 rpm — SIMULATED',
      machineProfile: MOTOR_PROFILE,
      isBaseline: false,
      baseline: null,
      simulated: true,
    },
    samples: makeBearingFault(MOTOR_PROFILE, FS, DURATION_S, 2, 'BPFI', 4000, 0),
  },
  {
    entry: {
      file: 'healthy-baseline.wav',
      title: 'Healthy motor (baseline) — SIMULATED',
      machineProfile: MOTOR_PROFILE,
      isBaseline: true,
      baseline: null,
      simulated: true,
    },
    samples: makeHealthy(MOTOR_PROFILE, FS, DURATION_S, 10, { snrDb: 10 }),
  },
  {
    entry: {
      file: 'imbalanced.wav',
      title: 'Imbalanced motor — SIMULATED',
      machineProfile: MOTOR_PROFILE,
      isBaseline: false,
      baseline: 'healthy-baseline.wav',
      simulated: true,
    },
    samples: makeImbalance(MOTOR_PROFILE, FS, DURATION_S, 11, 0.2, { snrDb: 10 }),
  },
  {
    entry: {
      file: 'misaligned.wav',
      title: 'Misaligned motor — SIMULATED',
      machineProfile: MOTOR_PROFILE,
      isBaseline: false,
      baseline: 'healthy-baseline.wav',
      simulated: true,
    },
    samples: makeMisalignment(MOTOR_PROFILE, FS, DURATION_S, 12, 0.15, { snrDb: 10 }),
  },
];

/** Scales the signal so its peak is exactly 	arget (keeps simulated samples clear of the clipping gate). */
function peakNormalize(samples: Float32Array, target: number): Float32Array {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak === 0) return samples;
  const g = target / peak;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * g;
  return out;
}

for (const { entry, samples } of simulated) {
  writeFileSync(join(OUT_DIR, entry.file), encodeWav(peakNormalize(samples, 0.5), FS));
  console.log(`wrote ${entry.file}`);
}

const manifestPath = join(OUT_DIR, 'samples.json');
const existingReal = readExistingRealEntries(manifestPath);
const realEntries = [
  ...existingReal,
  ...REAL_ENTRIES.filter((r) => !existingReal.some((e) => e.file === r.file)),
];
const manifest = [...realEntries, ...simulated.map((s) => s.entry)];
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`wrote samples.json (${manifest.length} entries)`);
