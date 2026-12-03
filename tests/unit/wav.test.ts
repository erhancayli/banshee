import { describe, it, expect } from 'vitest';
import { parseWav, encodeWav } from '../../src/audio/wav';

function ascii(s: string): number[] {
  return Array.from(s).map((c) => c.charCodeAt(0));
}
function u32(n: number): number[] {
  return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
}
function u16(n: number): number[] {
  return [n & 255, (n >> 8) & 255];
}
function i16(values: number[]): number[] {
  return values.flatMap((v) => u16(v & 0xffff));
}
function fmtChunk(channels: number, fs: number, bits = 16, format = 1): number[] {
  const blockAlign = (channels * bits) / 8;
  return [
    ...ascii('fmt '), ...u32(16), ...u16(format), ...u16(channels), ...u32(fs),
    ...u32(fs * blockAlign), ...u16(blockAlign), ...u16(bits),
  ];
}
function riff(chunks: number[], magic = 'RIFF'): ArrayBuffer {
  const bytes = [...ascii(magic), ...u32(4 + chunks.length), ...ascii('WAVE'), ...chunks];
  return new Uint8Array(bytes).buffer;
}
function dataChunk(payload: number[], declared = payload.length): number[] {
  return [...ascii('data'), ...u32(declared), ...payload];
}

describe('parseWav', () => {
  it('parses mono 16-bit PCM', () => {
    const r = parseWav(riff([...fmtChunk(1, 8000), ...dataChunk(i16([0, 16384, -16384, -32768]))]));
    if ('error' in r) throw new Error(r.error);
    expect(r.fs).toBe(8000);
    expect(Array.from(r.samples)).toEqual([0, 0.5, -0.5, -1]);
  });

  it('mixes stereo down to mono by averaging', () => {
    const r = parseWav(riff([...fmtChunk(2, 44100), ...dataChunk(i16([16384, 0, -16384, -16384]))]));
    if ('error' in r) throw new Error(r.error);
    expect(Array.from(r.samples)).toEqual([0.25, -0.5]);
  });

  it('skips a LIST chunk before data', () => {
    const list = [...ascii('LIST'), ...u32(4), ...ascii('INFO')];
    const r = parseWav(riff([...fmtChunk(1, 8000), ...list, ...dataChunk(i16([16384]))]));
    if ('error' in r) throw new Error(r.error);
    expect(Array.from(r.samples)).toEqual([0.5]);
  });

  it('honors the pad byte of an odd-sized chunk', () => {
    const odd = [...ascii('junk'), ...u32(3), 1, 2, 3, 0];
    const r = parseWav(riff([...fmtChunk(1, 8000), ...odd, ...dataChunk(i16([-16384]))]));
    if ('error' in r) throw new Error(r.error);
    expect(Array.from(r.samples)).toEqual([-0.5]);
  });

  it('clamps a data chunk that declares more bytes than present', () => {
    const r = parseWav(riff([...fmtChunk(1, 8000), ...dataChunk(i16([16384, 16384]), 1000)]));
    if ('error' in r) throw new Error(r.error);
    expect(r.samples.length).toBe(2);
  });

  it('returns an error for non-RIFF input without throwing', () => {
    expect('error' in parseWav(riff([...fmtChunk(1, 8000)], 'RIFX'))).toBe(true);
    expect('error' in parseWav(new ArrayBuffer(3))).toBe(true);
    expect('error' in parseWav(new Uint8Array(100).buffer)).toBe(true);
  });

  it('returns an error for non-16-bit input', () => {
    const r8 = parseWav(riff([...fmtChunk(1, 8000, 8), ...dataChunk([1, 2, 3])]));
    expect('error' in r8).toBe(true);
    const rf = parseWav(riff([...fmtChunk(1, 8000, 32, 3), ...dataChunk([0, 0, 0, 0])]));
    expect('error' in rf).toBe(true);
  });

  it('returns an error when the data chunk is missing', () => {
    expect('error' in parseWav(riff(fmtChunk(1, 8000)))).toBe(true);
  });

  it('round-trips through encodeWav', () => {
    const x = new Float32Array([0, 0.25, -0.75, 0.999]);
    const r = parseWav(encodeWav(x, 48000));
    if ('error' in r) throw new Error(r.error);
    expect(r.fs).toBe(48000);
    expect(r.samples.length).toBe(4);
  });
});
