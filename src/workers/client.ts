import type { Features, MachineProfile } from '../types';
import type { AnalyzeRequest, AnalyzeResponse } from './analyze.worker';
import type { ThinnedAnalysis } from './thin';

/** Rejection reason for a request that was discarded or whose client was disposed. */
export class AnalysisDiscardedError extends Error {
  constructor() {
    super('Analysis result discarded');
    this.name = 'AnalysisDiscardedError';
  }
}

interface Pending {
  resolve: (a: ThinnedAnalysis) => void;
  reject: (e: Error) => void;
}

export interface AnalysisHandle {
  id: number;
  promise: Promise<ThinnedAnalysis>;
}

export class AnalysisClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<AnalyzeResponse>) => {
      const res = e.data;
      const p = this.pending.get(res.id);
      if (!p) return; // discarded: ignore the late result
      this.pending.delete(res.id);
      if ('error' in res) p.reject(new Error(res.error));
      else p.resolve(res.analysis);
    };
    w.onerror = (ev) => {
      const err = new Error(ev.message || 'Analysis worker failed');
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
    };
    this.worker = w;
    return w;
  }

  /** Starts an analysis and returns its id so the caller can `discard(id)`. */
  start(x: Float32Array, fs: number, profile: MachineProfile): AnalysisHandle {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    const promise = new Promise<ThinnedAnalysis>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
    // Transfer the sample buffer (zero copy). Copy first if x is only a view on a larger buffer.
    const owned =
      x.byteOffset === 0 && x.byteLength === x.buffer.byteLength ? x : new Float32Array(x);
    const req: AnalyzeRequest = { id, x: owned, fs, profile };
    try {
      worker.postMessage(req, [owned.buffer]);
    } catch (err) {
      this.pending.delete(id);
      return { id, promise: Promise.reject(err instanceof Error ? err : new Error(String(err))) };
    }
    return { id, promise };
  }

  analyze(x: Float32Array, fs: number, profile: MachineProfile): Promise<ThinnedAnalysis> {
    return this.start(x, fs, profile).promise;
  }

  /** Ignores the result of request `id`; its promise rejects with AnalysisDiscardedError. */
  discard(id: number): void {
    const p = this.pending.get(id);
    if (!p) return;
    this.pending.delete(id);
    p.reject(new AnalysisDiscardedError());
  }

  /** Terminates the worker and discards every pending request. */
  dispose(): void {
    for (const p of this.pending.values()) p.reject(new AnalysisDiscardedError());
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
  }
}

export interface AudioData {
  samples: Float32Array;
  fs: number;
}

/**
 * Analyzes the baseline file first (when `baselineFile` is given) and returns its Features,
 * so they can be passed as the baseline to the diagnosis of the main file.
 * `load` fetches and decodes a file by name; a failure rejects.
 */
export async function analyzeBaselineFeatures(
  client: AnalysisClient,
  baselineFile: string | null | undefined,
  load: (file: string) => Promise<AudioData>,
  profile: MachineProfile,
): Promise<Features | undefined> {
  if (!baselineFile) return undefined;
  const { samples, fs } = await load(baselineFile);
  const a = await client.analyze(samples, fs, profile);
  return a.features;
}
