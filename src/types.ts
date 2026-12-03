export type LineHz = 50 | 60;

export interface Bearing {
  n: number;
  dMm: number;
  DMm: number;
  phiDeg: number;
  label?: string;
}

export interface MachineProfile {
  id: string;
  name: string;
  type: 'motor' | 'pump' | 'fan' | 'gearbox' | 'other';
  rpmNominal: number;
  lineHz: LineHz;
  bearing?: Bearing;
  blades?: number;
  teeth?: number;
}

export interface Spectrum {
  f: Float64Array;
  S: Float64Array;
  df: number;
}

export interface OrderFeature {
  k: number;
  levelDb: number;
  promDb: number;
}

export interface Features {
  speedHz: number;
  orders: OrderFeature[];
  bearing?: {
    threshold: number;
    scores: Record<'BPFO' | 'BPFI', { score: number; fStar: number }>;
  };
  recordedAt: string;
}

export interface Analysis {
  fs: number;
  raw: Spectrum;
  env: Spectrum & { band: [number, number]; kurtosis: number };
  speedHz: number;
  speedConfidence: 'high' | 'low';
  quality: { durationS: number; clipped: boolean; rmsDbfs: number };
  features: Features;
}

export interface Evidence {
  label: string;
  freqHz: number;
  promDb: number;
  deltaDb?: number;
}

export interface Finding {
  faultId: string;
  name: string;
  family: 'shaft' | 'bearing' | 'electrical' | 'flow' | 'gear';
  score: number;
  threshold: number;
  confidence: number;
  severity?: 'watch' | 'alarm';
  evidence: Evidence[];
  /** Set by rankFindings: listed after a higher-ranked finding that explains the same symptoms. */
  alsoPossible?: boolean;
  explanation: string;
  action: string;
}

export interface Detector {
  id: string;
  family: Finding['family'];
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null;
}
