export const RECORD_SECONDS = 10;
/** Live spectrogram analyser settings (tech.md: fftSize 4096, no smoothing). */
export const ANALYSER_FFT_SIZE = 4096;
export const ANALYSER_SMOOTHING = 0;

export interface RecordingResult {
  samples: Float32Array;
  fs: number;
}

export interface RecorderHandle {
  /** Stops capturing and returns the samples captured so far. Safe to call repeatedly. */
  stop(): Float32Array;
  /** Idempotent: stops tracks, disconnects nodes, closes the context unless already closed. */
  cleanup(): void;
  fs: number;
  /** Tap on the microphone source for the live spectrogram (absent if the context cannot create one). */
  analyser?: AnalyserNode;
}

/**
 * Starts a microphone recording.
 *
 * Must be called directly from a tap handler: the AudioContext is created and
 * resumed synchronously, before the first `await` (iOS Safari requirement).
 *
 * @param onProgress called with elapsed seconds as chunks arrive
 * @param onFinish called once when recording stops, whether by auto-stop at 10 s or by `stop()`
 */
export async function startRecording(
  onProgress?: (elapsedS: number) => void,
  onFinish?: (result: RecordingResult) => void,
): Promise<RecorderHandle> {
  // --- synchronous part: no await above this point ---
  const ctx = new AudioContext();
  const resumeP = ctx.resume();
  const fs = ctx.sampleRate;
  const maxSamples = Math.round(RECORD_SECONDS * fs);

  let stream: MediaStream | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let worklet: AudioWorkletNode | undefined;
  let sink: GainNode | undefined;
  let analyser: AnalyserNode | undefined;
  let cleaned = false;
  let stopped = false;
  let finished = false;
  let chunks: Float32Array[] = [];
  let total = 0;

  const collect = (): Float32Array => {
    const n = Math.min(total, maxSamples);
    const out = new Float32Array(n);
    let o = 0;
    for (const c of chunks) {
      if (o >= n) break;
      const take = Math.min(c.length, n - o);
      out.set(take === c.length ? c : c.subarray(0, take), o);
      o += take;
    }
    return out;
  };

  const safe = (fn: () => void): void => {
    try {
      fn();
    } catch {
      /* already disconnected / stopped */
    }
  };

  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    if (worklet) {
      const w = worklet;
      safe(() => {
        w.port.onmessage = null;
      });
    }
    stream?.getTracks().forEach((t) => safe(() => t.stop()));
    if (source) {
      const s = source;
      safe(() => s.disconnect());
    }
    if (worklet) {
      const w = worklet;
      safe(() => w.disconnect());
    }
    if (sink) {
      const g = sink;
      safe(() => g.disconnect());
    }
    if (analyser) {
      const a = analyser;
      safe(() => a.disconnect());
    }
    if (ctx.state !== 'closed') {
      safe(() => {
        void ctx.close().catch(() => undefined);
      });
    }
  };

  const stop = (): Float32Array => {
    stopped = true;
    const samples = collect();
    if (!finished) {
      finished = true;
      onFinish?.({ samples, fs });
    }
    cleanup();
    return samples;
  };

  try {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('getUserMedia is unavailable');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });

    // Plain public URL (respects Vite `base`); not a bundler-generated URL.
    await ctx.audioWorklet.addModule(`${import.meta.env.BASE_URL}recorder-worklet.js`);
    await resumeP;

    source = ctx.createMediaStreamSource(stream);
    worklet = new AudioWorkletNode(ctx, 'recorder-worklet');
    sink = ctx.createGain();
    sink.gain.value = 0;
    source.connect(worklet);
    worklet.connect(sink);
    sink.connect(ctx.destination);

    // Side tap for the live spectrogram. An AnalyserNode is processed without a path to
    // destination, so it does not need to join the zero-gain sink chain.
    if (typeof ctx.createAnalyser === 'function') {
      analyser = ctx.createAnalyser();
      analyser.fftSize = ANALYSER_FFT_SIZE;
      analyser.smoothingTimeConstant = ANALYSER_SMOOTHING;
      source.connect(analyser);
    }

    worklet.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (stopped) return;
      chunks.push(e.data);
      total += e.data.length;
      onProgress?.(Math.min(total, maxSamples) / fs);
      if (total >= maxSamples) stop();
    };
  } catch (err) {
    cleanup();
    chunks = [];
    throw err;
  }

  return { stop, cleanup, fs, analyser };
}
