import { analyze } from '../dsp/analyze';
import type { MachineProfile } from '../types';
import { thinSpectrum } from './thin';
import type { ThinnedAnalysis } from './thin';

export interface AnalyzeRequest {
  id: number;
  x: Float32Array;
  fs: number;
  profile: MachineProfile;
}

export type AnalyzeResponse =
  | { id: number; analysis: ThinnedAnalysis }
  | { id: number; error: string };

/** Runs the full analysis and thins the two spectra. `features` is sent in full. */
export function handleRequest(req: AnalyzeRequest): AnalyzeResponse {
  try {
    const a = analyze(req.x, req.fs, req.profile);
    const analysis: ThinnedAnalysis = {
      ...a,
      raw: thinSpectrum(a.raw),
      env: { ...thinSpectrum(a.env), band: a.env.band, kurtosis: a.env.kurtosis },
    };
    return { id: req.id, analysis };
  } catch (err) {
    return { id: req.id, error: err instanceof Error ? err.message : String(err) };
  }
}

self.onmessage = (e: MessageEvent<AnalyzeRequest>) => {
  const res = handleRequest(e.data);
  const transfer: Transferable[] = [];
  if ('analysis' in res) {
    transfer.push(res.analysis.raw.f.buffer, res.analysis.raw.S.buffer);
    transfer.push(res.analysis.env.f.buffer, res.analysis.env.S.buffer);
  }
  (self as unknown as Worker).postMessage(res, transfer);
};
