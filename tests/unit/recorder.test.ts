import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startRecording } from '../../src/audio/recorder';

interface MockCtx {
  state: string;
  sampleRate: number;
  resume: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  audioWorklet: { addModule: ReturnType<typeof vi.fn> };
  createMediaStreamSource: ReturnType<typeof vi.fn>;
  createGain: ReturnType<typeof vi.fn>;
  destination: object;
}

let ctx: MockCtx;
let order: string[];
let trackStop: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;

function node() {
  return { connect: vi.fn(), disconnect: vi.fn() };
}

beforeEach(() => {
  order = [];
  trackStop = vi.fn();
  ctx = {
    state: 'running',
    sampleRate: 44100,
    resume: vi.fn(() => {
      order.push('resume');
      return Promise.resolve();
    }),
    close: vi.fn(() => {
      ctx.state = 'closed';
      return Promise.resolve();
    }),
    audioWorklet: { addModule: vi.fn(() => Promise.resolve()) },
    createMediaStreamSource: vi.fn(() => node()),
    createGain: vi.fn(() => ({ ...node(), gain: { value: 1 } })),
    destination: {},
  };
  getUserMedia = vi.fn(() => {
    order.push('getUserMedia');
    return Promise.resolve({ getTracks: () => [{ stop: trackStop }] });
  });
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function () {
      order.push('create');
      return ctx;
    }),
  );
  vi.stubGlobal(
    'AudioWorkletNode',
    vi.fn(function () {
      return { ...node(), port: { onmessage: null } };
    }),
  );
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('startRecording', () => {
  it('creates and resumes the context before the first await', () => {
    const p = startRecording();
    // No microtask has run yet: only synchronous work is visible here.
    expect(order.slice(0, 2)).toEqual(['create', 'resume']);
    return p.then((h) => h.cleanup());
  });

  it('requests the microphone with all processing off and one channel', async () => {
    const h = await startRecording();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
    expect(h.fs).toBe(44100);
    h.cleanup();
  });

  it('cleanup called twice does not throw and closes the context once', async () => {
    const h = await startRecording();
    expect(() => {
      h.cleanup();
      h.cleanup();
    }).not.toThrow();
    expect(ctx.close).toHaveBeenCalledTimes(1);
    expect(trackStop).toHaveBeenCalledTimes(1);
  });

  it('exposes an analyser with fftSize 4096 and no smoothing when the context supports it', async () => {
    const analyser = { ...node(), fftSize: 2048, smoothingTimeConstant: 0.8 };
    const source = node();
    (ctx as MockCtx & { createAnalyser?: () => unknown }).createAnalyser = vi.fn(() => analyser);
    ctx.createMediaStreamSource = vi.fn(() => source);
    const h = await startRecording();
    expect(h.analyser).toBe(analyser);
    expect(analyser.fftSize).toBe(4096);
    expect(analyser.smoothingTimeConstant).toBe(0);
    expect(source.connect).toHaveBeenCalledWith(analyser);
    h.cleanup();
    expect(analyser.disconnect).toHaveBeenCalledTimes(1);
  });

  it('skips close() when the context is already closed', async () => {
    const h = await startRecording();
    ctx.state = 'closed';
    h.cleanup();
    expect(ctx.close).not.toHaveBeenCalled();
  });
});
