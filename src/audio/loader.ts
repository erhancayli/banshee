import type { MachineProfile } from '../types';
import { parseWav } from './wav';

export interface SampleManifestEntry {
  file: string;
  title: string;
  machineProfile: MachineProfile;
  isBaseline: boolean;
  baseline: string | null;
  simulated: boolean;
}

export type LoadedAudio = { samples: Float32Array; fs: number };

/** Decode any browser-supported format and mix to mono. The decoding context is always closed. */
async function decodeToMono(bytes: ArrayBuffer): Promise<LoadedAudio> {
  const Ctor: typeof AudioContext | undefined =
    typeof AudioContext !== 'undefined'
      ? AudioContext
      : (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) throw new Error('Audio decoding is not available.');
  const ctx = new Ctor();
  try {
    const buf = await ctx.decodeAudioData(bytes);
    const n = buf.length;
    const out = new Float32Array(n);
    const channels = buf.numberOfChannels;
    for (let c = 0; c < channels; c++) {
      const data = buf.getChannelData(c);
      for (let i = 0; i < n; i++) out[i] += data[i] / channels;
    }
    return { samples: out, fs: buf.sampleRate };
  } finally {
    try {
      if (ctx.state !== 'closed') await ctx.close();
    } catch {
      /* ignore */
    }
  }
}

/** WAV parser first (true sample rate), `decodeAudioData` as fallback. Never throws. */
export async function loadAudioFile(file: File): Promise<LoadedAudio | { error: string }> {
  try {
    const bytes = await file.arrayBuffer();
    const parsed = parseWav(bytes.slice(0));
    if (!('error' in parsed)) return parsed;
    return await decodeToMono(bytes);
  } catch {
    return { error: 'The file could not be read. WAV, M4A and MP3 are supported.' };
  }
}

/** Fetch a bundled sample from `samples/` (relative URL) and parse it. Throws on failure. */
export async function loadSample(entry: SampleManifestEntry): Promise<LoadedAudio> {
  const res = await fetch(`samples/${entry.file}`);
  if (!res.ok) throw new Error(`Sample ${entry.file} could not be loaded (${res.status}).`);
  const bytes = await res.arrayBuffer();
  const parsed = parseWav(bytes.slice(0));
  if (!('error' in parsed)) return parsed;
  return decodeToMono(bytes);
}
