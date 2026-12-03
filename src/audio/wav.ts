export type WavResult = { samples: Float32Array; fs: number } | { error: string };

function tag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

/** Parse a 16-bit PCM WAV file into mono Float32 samples. Never throws. */
export function parseWav(bytes: ArrayBuffer): WavResult {
  try {
    if (bytes.byteLength < 12) return { error: 'Not a WAV file (too short).' };
    const view = new DataView(bytes);
    if (tag(view, 0) !== 'RIFF' || tag(view, 8) !== 'WAVE') {
      return { error: 'Not a RIFF/WAVE file.' };
    }
    let fmt: { audioFormat: number; channels: number; fs: number; bits: number } | null = null;
    let dataStart = -1;
    let dataLen = 0;
    let offset = 12;
    while (offset + 8 <= bytes.byteLength) {
      const id = tag(view, offset);
      const size = view.getUint32(offset + 4, true);
      const body = offset + 8;
      if (id === 'fmt ') {
        if (body + 16 > bytes.byteLength) return { error: 'Truncated fmt chunk.' };
        fmt = {
          audioFormat: view.getUint16(body, true),
          channels: view.getUint16(body + 2, true),
          fs: view.getUint32(body + 4, true),
          bits: view.getUint16(body + 14, true),
        };
      } else if (id === 'data') {
        dataStart = body;
        dataLen = Math.min(size, bytes.byteLength - body);
        break;
      }
      offset = body + size + (size % 2);
    }
    if (!fmt) return { error: 'Missing fmt chunk.' };
    if (fmt.audioFormat !== 1 || fmt.bits !== 16) {
      return { error: 'Only 16-bit PCM WAV is supported.' };
    }
    if (fmt.channels < 1 || fmt.fs < 1) return { error: 'Invalid WAV format.' };
    if (dataStart < 0) return { error: 'Missing data chunk.' };
    const frameBytes = 2 * fmt.channels;
    const frames = Math.floor(dataLen / frameBytes);
    const samples = new Float32Array(frames);
    for (let i = 0; i < frames; i++) {
      let sum = 0;
      for (let c = 0; c < fmt.channels; c++) {
        sum += view.getInt16(dataStart + i * frameBytes + 2 * c, true) / 32768;
      }
      samples[i] = sum / fmt.channels;
    }
    return { samples, fs: fmt.fs };
  } catch {
    return { error: 'Could not read WAV file.' };
  }
}

/** Encode mono samples as 16-bit PCM WAV. */
export function encodeWav(samples: Float32Array, fs: number): ArrayBuffer {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, fs, true);
  v.setUint32(28, fs * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(s * 32768))), true);
  }
  return buf;
}
