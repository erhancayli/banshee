/**
 * src/dsp/analyze.ts
 * Full analysis pipeline — ties together all DSP stages.
 * Pure function — no DOM, no network, no localStorage, never throws.
 *
 * Data flow (tech.md steps 1–12):
 *   1. Subtract mean
 *   2. Quality gates
 *   3. Welch amplitude spectrum
 *   4. Envelope spectrum
 *   5. Nominal shaft frequency
 *   6. Speed estimation
 *   7. Bearing kinematics (if bearing profile present)
 *   8. Shaft order features
 *   9. CFAR threshold (if bearing profile present)
 *  10. Bearing fault scores (if bearing profile present)
 *  11. Assemble Analysis
 */

import type { Analysis, MachineProfile } from '../types';
import { qualityGates } from './quality';
import { welch } from './welch';
import { envelopeSpectrum } from './envelope';
import { estimateSpeed } from './speed';
import { bearingKinematics } from './kinematics';
import { shaftOrderFeatures } from './orders';
import { cfarThreshold } from './cfar';
import { searchScore } from './prominence';
import { rotorCombSearch } from './rotor-comb';

/**
 * Run the full BANSHEE analysis pipeline on a mono audio buffer.
 *
 * @param x       Mono samples as Float64Array (caller is responsible for conversion).
 * @param fs      Sample rate in Hz (read from AudioContext.sampleRate — never assumed).
 * @param profile Machine configuration including nominal speed, grid frequency, and
 *                optional bearing geometry.
 * @returns       Complete Analysis object; never throws.
 */
export function analyze(
  x: Float32Array | Float64Array,
  fs: number,
  profile: MachineProfile,
): Analysis {
  // 1. Subtract mean (DC removal / pre-processing)
  let mean = 0;
  for (let i = 0; i < x.length; i++) mean += x[i];
  mean /= x.length || 1;

  const xDc = new Float64Array(x.length);
  for (let i = 0; i < x.length; i++) xDc[i] = x[i] - mean;

  // 2. Quality gates
  const quality = qualityGates(x, fs);

  // 3. Welch amplitude spectrum (unmasked — used by all downstream steps except speed)
  const raw = welch(xDc, fs);

  // 4. Envelope spectrum (best kurtosis band)
  const env = envelopeSpectrum(xDc, fs);

  // 5. Nominal shaft frequency
  const nomHz = profile.rpmNominal / 60;

  // 6. Speed estimation (internally applies hum masking; uses unmasked raw externally)
  const { speedHz, confidence: speedConfidence } = estimateSpeed(raw, nomHz, profile.lineHz);

  // 7. Shaft frequency for feature extraction
  const fr = speedHz;

  // 8. Bearing kinematics (optional)
  const kin = profile.bearing ? bearingKinematics(profile.bearing, fr) : undefined;

  // 9. Shaft order features (always computed on unmasked raw spectrum)
  const orders = shaftOrderFeatures(raw, fr);

  // 10. CFAR threshold
  const threshold = kin ? cfarThreshold(env, fr, kin.BPFO, kin.BPFI) : 6;

  // 11. Bearing fault scores (only when bearing geometry is available)
  let bearingFeatures: Analysis['features']['bearing'];
  if (kin) {
    const bpfoResult = searchScore(env.f, env.S, kin.BPFO);
    const bpfiResult = searchScore(env.f, env.S, kin.BPFI);
    bearingFeatures = {
      threshold,
      scores: {
        BPFO: bpfoResult,
        BPFI: bpfiResult,
      },
    };
  }

  // Envelope comb summary (nameplate speed), stored so a baseline can suppress the rotor finding.
  const rc = rotorCombSearch(env, nomHz);

  // 12. Assemble and return Analysis
  return {
    fs,
    raw,
    env,
    speedHz: fr,
    speedConfidence,
    quality,
    features: {
      speedHz: fr,
      orders,
      bearing: bearingFeatures,
      ...(rc ? { rotorComb: { g: rc.g, comb: rc.comb, fires: rc.fires } } : {}),
      recordedAt: new Date().toISOString(),
    },
  };
}
