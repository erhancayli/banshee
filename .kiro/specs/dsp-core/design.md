# Design Document: dsp-core

## Overview

This document covers the technical design for the BANSHEE DSP core: the project scaffold, shared TypeScript
types, all pure DSP functions, the seeded ghost simulator, the demo-sample generator, the empty detector
registry scaffold, and the full test suite (nine golden property tests plus example-based unit tests).

No UI components, audio-capture code, Web Worker wiring, React pages, or fault detectors are in scope.
Every function described here is pure (no DOM, no network, no localStorage).

The analysis pipeline implements the algorithm in `tech.md` steps 1–12 exactly. The ghost simulator
implements the seeded signal model from `tech.md` exactly. All commands work in Windows PowerShell.

---

## Architecture

The core is split into four independent layers, each with no upward dependencies:

```
┌─────────────────────────────────────────────────────────────────────┐
│  scripts/                                                           │
│    make-samples.ts    guard-golden.mjs                              │
├─────────────────────────────────────────────────────────────────────┤
│  tests/                                                             │
│    golden/  (P1–P9 property tests)   unit/  (example-based)        │
├─────────────────────────────────────────────────────────────────────┤
│  src/ghosts/                                                        │
│    prng.ts  healthy.ts  imbalance.ts  misalignment.ts               │
│    looseness.ts  bearing.ts  index.ts                               │
├─────────────────────────────────────────────────────────────────────┤
│  src/dsp/                                                           │
│    fft.ts  welch.ts  envelope.ts  prominence.ts  speed.ts           │
│    kinematics.ts  cfar.ts  orders.ts  quality.ts  analyze.ts        │
│    index.ts                                                         │
├─────────────────────────────────────────────────────────────────────┤
│  src/types.ts   src/detectors/registry.ts                           │
└─────────────────────────────────────────────────────────────────────┘
```

**Dependency rules:**
- `src/dsp/` imports only from `src/types.ts` and other files within `src/dsp/`.
- `src/ghosts/` imports from `src/dsp/` and `src/types.ts`.
- `src/detectors/registry.ts` imports from `src/types.ts` only.
- `scripts/` imports from `src/ghosts/` and uses Node.js `fs`.
- `tests/` imports from `src/dsp/`, `src/ghosts/`, and `src/detectors/registry.ts`.

---

## Components and Interfaces

### File layout

```
src/
  types.ts
  dsp/
    fft.ts          — fft(), ifft(), ifftComplex(), nextPow2()
    welch.ts        — welch()
    envelope.ts     — envelopeSpectrum()
    prominence.ts   — prom(), searchScore()
    speed.ts        — estimateSpeed()
    kinematics.ts   — bearingKinematics()
    cfar.ts         — cfarThreshold()
    orders.ts       — shaftOrderFeatures()
    quality.ts      — qualityGates()
    analyze.ts      — analyze()
    index.ts        — re-exports everything
  ghosts/
    prng.ts         — mulberry32(), gaussian()
    healthy.ts      — makeHealthy()
    imbalance.ts    — makeImbalance()
    misalignment.ts — makeMisalignment()
    looseness.ts    — makeLooseness()
    bearing.ts      — makeBearingFault()
    index.ts        — re-exports
  detectors/
    registry.ts     — empty registry array + RegistryEntry interface
scripts/
  guard-golden.mjs
  make-samples.ts
tests/
  golden/
    p1-fft-roundtrip.test.ts
    p2-welch-peak.test.ts
    p3-bearing-identities.test.ts
    p4-speed-accuracy.test.ts
    p5-bearing-detection.test.ts
    p6-false-alarms.test.ts
    p7-registry-coverage.test.ts
    p8-placement-robustness.test.ts
    p9-hum-honesty.test.ts
  unit/
    bearing-kinematics.test.ts
    fft-amplitude.test.ts
    quality-gates.test.ts
    welch-segment.test.ts
```

### TypeScript project references

`tsconfig.json` at the root references three child configs; `tsc -b` at the root compiles all three:

```json
// tsconfig.json  (root — unchanged, just references)
{ "files": [], "references": [
    { "path": "./tsconfig.src.json" },
    { "path": "./tsconfig.tests.json" },
    { "path": "./tsconfig.scripts.json" }
]}
```

```json
// tsconfig.src.json
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "noEmit": true,
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.src.tsbuildinfo"
  },
  "include": ["src"]
}
```

```json
// tsconfig.tests.json
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": ["vitest/globals"],
    "noEmit": true,
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.tests.tsbuildinfo"
  },
  "references": [{ "path": "./tsconfig.src.json" }],
  "include": ["tests"]
}
```

```json
// tsconfig.scripts.json
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "types": ["node"],
    "noEmit": true,
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.scripts.tsbuildinfo"
  },
  "references": [{ "path": "./tsconfig.src.json" }],
  "include": ["scripts"]
}
```

> `@types/node` is required as a dev dependency for `tsconfig.scripts.json` and `scripts/make-samples.ts`. Add it alongside `vitest` and `fast-check`.

> **Why noEmit:** Using `composite: true` with `outDir` causes `tsc -b` to emit `.js` files next to `tests/` and `scripts/`, which Vitest would discover and run as duplicate test files. `noEmit: true` with `tsBuildInfoFile` gives the same incremental build caching without emitting any files. This follows the Vite React-TS template pattern.

### Vitest configuration

```ts
// vitest.config.ts — fast suite (5 property runs)
import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    env: { PROPERTY_RUNS: '5' },
    exclude: ['**/node_modules/**', '**/dist/**']
  }
})
```

```ts
// vitest.full.config.ts — full suite (25 property runs)
import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    env: { PROPERTY_RUNS: '25' },
    exclude: ['**/node_modules/**', '**/dist/**']
  }
})
```

### package.json scripts

```json
{
  "scripts": {
    "test":        "vitest run --config vitest.config.ts",
    "test:full":   "vitest run --config vitest.full.config.ts",
    "test:unit":   "vitest run tests/unit",
    "typecheck":   "tsc -b",
    "guard:golden":"node scripts/guard-golden.mjs",
    "check":       "npm run guard:golden && npm run typecheck && npm run test",
    "samples":     "tsx scripts/make-samples.ts"
  }
}
```

`&&` inside `package.json` scripts is safe on Windows because npm invokes `cmd.exe` internally.
Direct PowerShell terminal commands must NOT chain with `&&`; call `npm run` scripts instead.

---

## Data Models

### src/types.ts

Verbatim interfaces from `tech.md`. No implementation code — only type declarations.

```ts
export type LineHz = 50 | 60;

export interface Bearing {
  n: number; dMm: number; DMm: number; phiDeg: number; label?: string;
}
export interface MachineProfile {
  id: string; name: string; type: 'motor'|'pump'|'fan'|'gearbox'|'other';
  rpmNominal: number; lineHz: LineHz; bearing?: Bearing;
  blades?: number; teeth?: number;
}
export interface Spectrum { f: Float64Array; S: Float64Array; df: number }

export interface OrderFeature { k: number; levelDb: number; promDb: number }

export interface Features {
  speedHz: number; orders: OrderFeature[];
  bearing?: { threshold: number; scores: Record<'BPFO'|'BPFI', { score: number; fStar: number }> };
  recordedAt: string;
}
export interface Analysis {
  fs: number; raw: Spectrum;
  env: Spectrum & { band: [number, number]; kurtosis: number };
  speedHz: number; speedConfidence: 'high'|'low';
  quality: { durationS: number; clipped: boolean; rmsDbfs: number };
  features: Features;
}
export interface Evidence { label: string; freqHz: number; promDb: number; deltaDb?: number }

export interface Finding {
  faultId: string; name: string;
  family: 'shaft'|'bearing'|'electrical'|'flow'|'gear';
  score: number; threshold: number; confidence: number;
  severity?: 'watch'|'alarm'; evidence: Evidence[];
  explanation: string; action: string;
}
export interface Detector {
  id: string; family: Finding['family'];
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null;
}
```

### src/detectors/registry.ts

Starts empty. The `/summon` workflow populates it as detectors are added.

```ts
import type { Detector, MachineProfile, Features } from '../types';

export interface RegistryEntry {
  detector: Detector;
  ghost: (seed: number, options: { gainDb?: number; snrDb?: number }) => Float32Array;
  profile: MachineProfile;
}

export const registry: RegistryEntry[] = [];
```

---

## DSP Function Specifications

### src/dsp/fft.ts

**`nextPow2(n: number): number`**
Returns the smallest power of two ≥ `n`. Used by `welch`, `envelopeSpectrum`, and `fft` itself.

**`fft(x: Float64Array): { re: Float64Array; im: Float64Array }`**

Iterative Cooley-Tukey radix-2 decimation-in-time (DIT) FFT:

1. Pad input to `N = nextPow2(x.length)` by zero-filling a new array.
2. Apply bit-reversal permutation in-place.
3. Run `log₂(N)` butterfly passes. Each pass s = 1..log₂(N):
   - Half-length `m = 2^s`, twiddle stride `m/2`.
   - Twiddle factor `W = exp(-2πi k/m)` for k = 0..m/2−1.
   - Butterfly: `(re[j], im[j])` and `(re[j+m/2], im[j+m/2])` updated with standard DIT butterfly.
4. Return `{ re, im }` both of length `N`.

**Parseval relation:** `Σ|X[k]|² / N = Σx[n]²` within relative error 1×10⁻⁶.

**`ifft(re: Float64Array, im: Float64Array): Float64Array`**

IFFT via conjugate trick:
1. Negate `im` (conjugate inputs).
2. Apply forward `fft({ re, negIm })`.
3. Negate `im` of output (conjugate outputs).
4. Divide both `re` and `im` by `N`.
5. Return `re` (the real part of the result).

Round-trip guarantee: `max |ifft(fft(x).re, fft(x).im)[n] - x[n]| < 1×10⁻⁹`.

**`ifftComplex(re: Float64Array, im: Float64Array): { re: Float64Array; im: Float64Array }`**

Returns the full complex inverse FFT result (both real and imaginary parts). Used by `envelopeSpectrum` to obtain the analytic signal as a complex array.

```
1. Negate im (conjugate inputs).
2. Apply forward fft({ re, negIm }).
3. Negate im of output (conjugate outputs).
4. Divide both re and im by N.
5. Return { re, im } (the full complex result).
```

`ifft` continues to exist and returns only the real part (used by P1 round-trip test). `ifftComplex` is used only by `envelopeSpectrum`.

### src/dsp/welch.ts

**`welch(x: Float64Array, fs: number): Spectrum`**

```
nper = nextPow2(Math.round(fs * 1.0))   // 65536 at 48 kHz
hop  = nper / 2                          // 50 % overlap
hann[n] = 0.5 * (1 - cos(2π n / (nper - 1)))  for n = 0..nper-1

accum[k] = 0  for k = 0..nper/2         // accumulate raw power per bin

nseg = 0
For each full segment at offset s = 0, hop, 2*hop, ... while s + nper <= x.length:
  seg[n] = x[s + n] * hann[n]  for n = 0..nper-1
  X = fft(seg)
  For k = 0..nper/2: accum[k] += re[k]² + im[k]²    // no division by nper here
  nseg += 1

If nseg == 0 (signal shorter than nper):
  Pad x to nper with zeros, apply Hann window, FFT once
  For k = 0..nper/2: accum[k] = re[k]² + im[k]²
  nseg = 1

S[k] = sqrt(accum[k] / nseg)
f[k] = k * fs / nper
df   = fs / nper
```

**Key rule:** Only full segments (where `s + nper <= x.length`) are used. No zero-padded partial segment at the end (except the special case when the whole signal is shorter than `nper`). This matches the validated prototype and ensures the unit test `A · Σhann / 2` expectation is correct.

> **Why no normalization by nper:** The pipeline never applies an amplitude-correction factor. The expected Welch peak amplitude for a pure tone of amplitude A is `A · Σhann / 2`, where `Σhann = sum of the nper-length Hann window`. Unit tests verify the peak against this unnormalized expectation within 10 %.

Output `Spectrum`: `f` and `S` have length `nper/2 + 1`; `df = fs/nper`.

At `fs = 48000`: `nper = 65536`, `df ≈ 0.7324 Hz`.

### src/dsp/envelope.ts

**`envelopeSpectrum(x: Float64Array, fs: number): Spectrum & { band: [number, number]; kurtosis: number }`**

The key optimization is that the forward FFT of the zero-padded record is computed **once** and reused for
every candidate band.

```
Candidate bands (Hz): [500,1500], [1000,3000], [2000,5000], [3000,8000], [5000,12000], [8000,18000]
Clip upper edges to 0.45*fs; drop bands where (clipped upper - lower) < 500 Hz.

N_zp = nextPow2(x.length)
X = fft(zeroPad(x, N_zp))   ← computed ONCE

For each kept band [fLo, fHi]:
  iLo = ceil(fLo * N_zp / fs)
  iHi = floor(fHi * N_zp / fs)
  Y = copy of X
  Zero Y bins 0..iLo-1 and iHi+1..N_zp-1  (outside band)
  Double Y bins 1..N_zp/2-1               (Hilbert: positive freq gain ×2)
  Zero Y bins N_zp/2+1..N_zp-1            (zero negative frequencies)
  a_complex = ifftComplex(Y.re, Y.im), trimmed to x.length  → complex analytic signal
  v = a_complex.re   (real part of analytic signal)
  μ = mean(v)
  v_centered = v - μ
  kurtosis = mean(v_centered^4) / mean(v_centered^2)^2    // center once only

bestBand = band with maximum kurtosis
a_best = ifftComplex(Y_bestBand.re, Y_bestBand.im), trimmed to x.length
e[n] = sqrt(a_best.re[n]^2 + a_best.im[n]^2)   // magnitude of complex analytic signal
e -= mean(e)
Return welch(e, fs) merged with { band: bestBand, kurtosis: bestKurtosis }
```

> The envelope `e` is the magnitude of the complex analytic signal: `sqrt(re² + im²)`. Kurtosis is computed on the real part of the analytic signal, centered once. The final spectrum is computed on `e - mean(e)`.

**NaN contract:** `envelopeSpectrum` never produces NaN in its output spectrum; all arithmetic is over
real finite numbers.

### src/dsp/prominence.ts

**`prom(f: Float64Array, S: Float64Array, f0: number): number`**

NaN-aware prominence computation:

```
df = f[1] - f[0]
h  = max(0.01 * f0, 1.5 * df)

Peak window: bins where f[k] ∈ [f0 - h, f0 + h]
  peak = max(S[k]) ignoring NaN; if all NaN or empty → return -99

Context window: bins where f[k] ∈ [0.75*f0, 1.25*f0] AND f[k] ∉ [f0 - h, f0 + h]
  floor = median(S[k]) ignoring NaN; if all NaN or empty → return -99

return 20 * log10(peak / floor)
```

The NaN-aware contract means: bins explicitly set to `NaN` (by the hum-masking step inside
`estimateSpeed`) are skipped by both `max` and `median`. A window containing only NaN returns −99.

**`searchScore(f: Float64Array, S: Float64Array, fp: number): { score: number; fStar: number }`**

```
f* = f[argmax S[k]] where f[k] ∈ [0.97*fp, 1.03*fp] (NaN-aware max)
score = (prom(f, S, f*) + max(prom(f, S, 2*f*), prom(f, S, 3*f*))) / 2
return { score, fStar: f* }
```

### src/dsp/speed.ts

**`estimateSpeed(raw: Spectrum, nominalHz: number, lineHz: LineHz): { speedHz: number; confidence: 'high'|'low' }`**

Masking is an **internal** implementation detail; the caller passes the unmasked `raw` spectrum.

```
Step 1 — Internal hum masking:
  masked = Float64Array copy of raw.S
  For m = 1, 2, 3, ... while m * 2 * lineHz ≤ 2000:
    humHz = m * 2 * lineHz
    For each bin k where |raw.f[k] - humHz| ≤ 1.5 * raw.df:
      masked[k] = NaN

Step 2 — Coarse search:
  g = 0.88*nominalHz, 0.88*nominalHz + df/4, ..., 1.13*nominalHz
  For each g:
    score(g) = Σ_{k=1..5} max(prom(raw.f, masked, k*g) - 6, 0)
  bestG = argmax score
  If max score < 10: return { speedHz: nominalHz, confidence: 'low' }

Step 3 — Parabolic refinement:
  qualified = []
  For k = 1..5:
    window = [k*bestG - max(0.01*k*bestG, 1.5*df), k*bestG + max(0.01*k*bestG, 1.5*df)]
    j = index of max non-NaN bin in masked within window
    If j not found: skip
    If masked[j-1] is NaN or masked[j+1] is NaN: skip  (neighbours must exist)
    If NOT (masked[j] >= masked[j-1] AND masked[j] >= masked[j+1]): skip  (strict local max)
    p = prom(raw.f, masked, raw.f[j])
    If p < 10: skip
    a = ln(masked[j-1]), b = ln(masked[j]), c = ln(masked[j+1])
    den = a - 2*b + c
    If den >= 0: skip  (not concave)
    δ = clamp(0.5*(a - c) / den, -0.5, 0.5)
    est = (raw.f[j] + δ * raw.df) / k
    qualified.push({ est, weight: p })

Step 4 — Result:
  If qualified.length > 0:
    speedHz = Σ(w * est) / Σw  (prominence-weighted mean)
    return { speedHz, confidence: 'high' }
  Else:
    return { speedHz: bestG, confidence: 'low' }
```

**Why masking is internal:** The features pipeline (shaft orders, bearing scores) uses the unmasked spectrum
so that real signal energy at hum frequencies is not suppressed. Speed estimation is the only step that
benefits from masking.

### src/dsp/kinematics.ts

**`bearingKinematics(profile: Bearing, fr: number): { BPFO: number; BPFI: number; BSF: number; FTF: number }`**

```
c    = (profile.dMm / profile.DMm) * cos(profile.phiDeg * π / 180)
BPFO = profile.n / 2 * fr * (1 - c)
BPFI = profile.n / 2 * fr * (1 + c)
BSF  = profile.DMm / (2 * profile.dMm) * fr * (1 - c²)
FTF  = fr / 2 * (1 - c)
```

**Preset 6205** (n=9, dMm=7.94, DMm=39.04, phiDeg=0): at fr = 1450/60 ≈ 24.167 Hz →
BPFO ≈ 86.63 Hz, BPFI ≈ 130.87 Hz, BSF ≈ 56.95 Hz, FTF ≈ 9.63 Hz.

**Mathematical identities** that must hold for all valid inputs (relative error < 1×10⁻¹²):
- `BPFO + BPFI = n · fr`
- `FTF = BPFO / n`

### src/dsp/cfar.ts

**`cfarThreshold(env: Spectrum, fr: number, bpfo: number, bpfi: number): number`**

```
known = new Set()
For k = 1..10: add k*fr, k*bpfo, k*bpfi to known

grid = 480 evenly spaced points in [0.5*min(bpfo,bpfi), 1.6*max(bpfo,bpfi)]

kept = grid.filter(g =>
  for every kf in known:
    |g - kf| > 0.06*kf  AND  |2*g - kf| > 0.06*kf
)

scores = kept.map(g => searchScore(env.f, env.S, g).score)
threshold = max(6, percentile99(scores))   // linear interpolation at 99th percentile
```

### src/dsp/orders.ts

**`shaftOrderFeatures(raw: Spectrum, fr: number): OrderFeature[]`**

Orders k = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10].

```
For each k:
  window = k*fr ± max(0.01*k*fr, 1.5*raw.df)
  levelDb = 20 * log10(max(raw.S[i]) for bins where raw.f[i] ∈ window)
            (uses UNMASKED raw spectrum)
  promDb  = prom(raw.f, raw.S, k*fr)
  → OrderFeature { k, levelDb, promDb }
```

### src/dsp/quality.ts

**`qualityGates(x: Float64Array, fs: number): { durationS: number; clipped: boolean; rmsDbfs: number }`**

```
durationS = x.length / fs
clipped   = (count of samples where |x[i]| >= 0.999) / x.length > 0.001
rms       = sqrt(mean(x[i]²))
rmsDbfs   = 20 * log10(rms)
```

Pass conditions: `durationS >= 8 AND !clipped AND rmsDbfs >= -60`.
The function returns the metrics unconditionally; callers decide how to surface failures.

### src/dsp/analyze.ts

**`analyze(x: Float64Array, fs: number, profile: MachineProfile): Analysis`**

Data flow through the pipeline (steps 1–12 from `tech.md`):

```
 x (Float32Array input)
 │
 ├─ 1. Subtract mean: x_dc = x - mean(x)
 │
 ├─ 2. quality = qualityGates(x_dc, fs)
 │
 ├─ 3. raw = welch(x_dc, fs)
 │
 ├─ 4. env = envelopeSpectrum(x_dc, fs)
 │
 ├─ 5. nomHz = profile.rpmNominal / 60
 │
 ├─ 6. { speedHz, speedConfidence } = estimateSpeed(raw, nomHz, profile.lineHz)
 │       └── internally masks hum bins; uses raw.f/S unmasked for all other steps
 │
 ├─ 7. fr = speedHz
 │
 ├─ 8. kin = profile.bearing
 │             ? bearingKinematics(profile.bearing, fr)
 │             : undefined
 │
 ├─ 9. orders = shaftOrderFeatures(raw, fr)   ← unmasked raw
 │
 ├─ 10. threshold = kin
 │                   ? cfarThreshold(env, fr, kin.BPFO, kin.BPFI)
 │                   : 6
 │
 ├─ 11. bearing scores (if kin):
 │        bpfoResult = searchScore(env.f, env.S, kin.BPFO)
 │        bpfiResult = searchScore(env.f, env.S, kin.BPFI)
 │
 └─ 12. Assemble and return Analysis:
          {
            fs, raw, env,
            speedHz: fr, speedConfidence,
            quality,
            features: {
              speedHz: fr,
              orders,
              bearing: kin ? { threshold, scores: { BPFO: bpfoResult, BPFI: bpfiResult } } : undefined,
              recordedAt: new Date().toISOString()
            }
          }
```

---

## Ghost Simulator Design

### src/ghosts/prng.ts

**`mulberry32(seed: number): () => number`**

Returns a closure over a mutable 32-bit state. Each call advances the state using the mulberry32
xorshift sequence and returns a float in [0, 1). Same seed → identical sequence every time.

```ts
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;              // Weyl counter: only ever advances (full 2^32 period)
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;                     // mix a temporary copy, never the state itself
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

**`gaussian(prng: () => number): number`**

Box–Muller transform: `u1 = 1 − prng()` (in (0, 1], avoids ln 0), `u2 = prng(); return sqrt(-2*ln(u1)) * cos(2π*u2)`.

### src/ghosts/healthy.ts

**`makeHealthy(profile, fs, durationS, seed, options?)`**

```
Options: { gainDb = 0, snrDb = Infinity, fundamentalAttenuationDb = 0 }

N    = Math.round(fs * durationS)
prng = mulberry32(seed)
φ1   = prng() * 2π
φ2   = prng() * 2π
att1 = 10^(-fundamentalAttenuationDb / 20)   // phone mic roll-off emulation
fr   = profile.rpmNominal / 60
lineHz = profile.lineHz

x[n] = att1 * 0.05 * sin(2π*fr*(n/fs) + φ1)
     + 0.03 * sin(2π*2*fr*(n/fs) + φ2)
     + 0.04 * sin(2π*2*lineHz*(n/fs))

If snrDb < Infinity:
  P_ref = 0.0105
  σ = sqrt(P_ref / 10^(snrDb/10))
  x[n] += σ * gaussian(prng)   for each n

x *= 10^(gainDb / 20)
return Float32Array(x)
```

The fixed `P_ref = 0.0105` is the reference signal power used throughout the ghost simulator.

### src/ghosts/bearing.ts

**`makeBearingFault(profile, fs, durationS, seed, faultType, fRes, snrDb, options?)`**

```
Options: { gainDb = 0, fundamentalAttenuationDb = 0 }

background = makeHealthy(profile, fs, durationS, seed,
               { gainDb: 0, snrDb: Infinity,
                 fundamentalAttenuationDb: options.fundamentalAttenuationDb })

kin      = bearingKinematics(profile.bearing!, fr)
fFault   = faultType === 'BPFO' ? kin.BPFO : kin.BPFI
ringLen  = Math.round(0.01 * fs)   // 10 ms
ζ        = 0.05
prng     = mulberry32(seed + 1)    // separate PRNG stream for impacts

Build impact train:
  t_next = 0
  impacts = Float32Array(N)   // zero-filled
  While t_next < durationS:
    t_i = t_next
    idx_start = Math.round(t_i * fs)
    For r = 0..ringLen-1:
      t_r = r / fs
      amp = exp(-ζ * 2π * fRes * t_r) * sin(2π * fRes * t_r)
      If faultType === 'BPFI': amp *= 0.6 + 0.4 * cos(2π * fr * t_i)
      If idx_start + r < N: impacts[idx_start + r] += amp
    jitter = gaussian(prng) * 0.01
    t_next += (1/fFault) * (1 + jitter)

P_ref = mean(impacts²)   // power of impact train; fallback 0.0105 if zero

x = background + impacts

σ = sqrt(P_ref / 10^(snrDb/10))
x[n] += σ * gaussian(prng)   for each n

x *= 10^(gainDb / 20)
return Float32Array(x)
```

### Ghost functions for imbalance, misalignment, looseness

All three call `makeHealthy` internally (forwarding `gainDb`, `snrDb`) and add fault-specific signal content
on top. They use separate PRNG streams derived from the caller's seed.

**`makeImbalance(profile, fs, durationS, seed, A, options?)`**:
Adds `A * sin(2π*fr*t + φ1)` to the 1× component (same phase φ1 as makeHealthy would use with the same seed).

**`makeMisalignment(profile, fs, durationS, seed, A, options?)`**:
Adds `A * sin(2π*2*fr*t + φ2)` to the 2× component (same phase φ2).

**`makeLooseness(profile, fs, durationS, seed, options?)`**:
Draws amplitudes for 1×, 2× and orders 3–10 from U(0.02, 0.08) using `mulberry32(seed)`.
Adds `0.04 * sin(2π * 0.5 * fr * t)` for the sub-harmonic.
Random phases for each added order drawn from the same PRNG.

---

## Scripts

### scripts/guard-golden.mjs

```mjs
import { execSync } from 'child_process';
const changed = execSync('git diff --name-only -- tests/golden', { encoding: 'utf8' }).trim();
if (changed) {
  console.error(
    'Golden properties are protected: revert tests/golden ' +
    '(git restore tests/golden) and fix the code instead'
  );
  process.exit(1);
}
```

Exits 0 on an unmodified golden suite; exits 1 if any `tests/golden/*.test.ts` has uncommitted changes.

### scripts/make-samples.ts

Structure:

```
1. Import ghost functions from '../src/ghosts/index'
2. Import fs from 'node:fs'
3. Define PRESET_6205: Bearing = { n:9, dMm:7.94, DMm:39.04, phiDeg:0, label:'6205' }
4. Define MOTOR_PROFILE: MachineProfile with rpmNominal:1450, lineHz:50, bearing: PRESET_6205
5. Define MOTOR_NO_BEARING: same but no bearing (for imbalance/misalignment manifest entries)
6. mkdirSync('public/samples', { recursive: true })
7. Generate and write each WAV:
   - outer-race.wav:      makeBearingFault(MOTOR_PROFILE, 48000, 10, 1, 'BPFO', 3500, 0)
   - inner-race.wav:      makeBearingFault(MOTOR_PROFILE, 48000, 10, 2, 'BPFI', 4000, 0)
   - healthy-baseline.wav: makeHealthy(MOTOR_PROFILE, 48000, 10, 10)
   - imbalanced.wav:      makeImbalance(MOTOR_PROFILE, 48000, 10, 11, 0.2)
   - misaligned.wav:      makeMisalignment(MOTOR_PROFILE, 48000, 10, 12, 0.15)
8. Write samples.json manifest
```

**WAV header layout (44 bytes, little-endian):**

| Offset | Size | Field | Value |
|--------|------|-------|-------|
| 0 | 4 | ChunkID | "RIFF" |
| 4 | 4 | ChunkSize | 36 + dataSize |
| 8 | 4 | Format | "WAVE" |
| 12 | 4 | Subchunk1ID | "fmt " |
| 16 | 4 | Subchunk1Size | 16 |
| 20 | 2 | AudioFormat | 1 (PCM) |
| 22 | 2 | NumChannels | 1 |
| 24 | 4 | SampleRate | 48000 |
| 28 | 4 | ByteRate | 96000 |
| 32 | 2 | BlockAlign | 2 |
| 34 | 2 | BitsPerSample | 16 |
| 36 | 4 | Subchunk2ID | "data" |
| 40 | 4 | Subchunk2Size | numSamples × 2 |
| 44 | … | PCM data | Int16 LE |

Encoding: `sample_int16 = clamp(sample_float32, -1, 1) * 32767`, written as Int16 little-endian.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

All property tests live in `tests/golden/`. They use `fast-check` and read their run count from
`process.env.PROPERTY_RUNS` (default 25). The fast suite (vitest.config.ts) runs 5 iterations;
the full suite (vitest.full.config.ts) runs 25.

```ts
const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
// every test: fc.assert(fc.property(...), { numRuns: RUNS, seed: 42 })
```

---

### Property 1: FFT round-trip and Parseval

For any `Float64Array` `x` of length up to 2²⁰, applying the forward FFT and then the inverse FFT
reconstructs `x` with maximum absolute error below 1×10⁻⁹; and the energy computed from the FFT output
equals the energy of `x` within a relative error of 1×10⁻⁶.

**Validates: Requirements 3.2, 3.3**

---

### Property 2: Welch peak localization

For any pure tone at a randomly chosen frequency `f0 ∈ [20, 0.4·fs]`, the Welch spectrum peak bin is
within ±1 bin of `f0`.

**Validates: Requirements 3.5**

---

### Property 3: Bearing kinematic identities

For any valid bearing geometry (random `n ∈ [4, 20]`, `dMm ∈ [3, 20]`, `DMm ∈ [25, 100]`,
`phiDeg ∈ [0, 25]`) and any shaft frequency `fr ∈ [5, 100]` Hz, the computed bearing frequencies
satisfy `BPFO + BPFI = n · fr` and `FTF = BPFO / n`, each within relative error 1×10⁻¹².

**Validates: Requirements 3.11**

---

### Property 4: Speed estimation accuracy

For any harmonic series with the fundamental attenuated up to 30 dB (emulating phone microphone
roll-off) and nominal speed within ±10 % of truth (fr ∈ [10, 50] Hz), `estimateSpeed` returns
`confidence: 'high'` and a value within ±0.5 % of the true shaft frequency.

**Validates: Requirements 3.9**

---

### Property 5: Bearing fault detection (via analyze)

Uses the full pipeline on 6-second, 48 kHz signals with the 6205 bearing profile. Nominal rpm is perturbed by up to ±3 % of the true rpm.

For random `fr ∈ [10, 50]` Hz, `fRes ∈ [2.5, 7]` kHz, SNR ≥ −10 dB:

1. Build `profile` with `rpmNominal = fr * 60 * (1 + U(-0.03, 0.03))` and the 6205 bearing.
2. `x_outer = makeBearingFault(profile_true_fr, 48000, 6, seed, 'BPFO', fRes, snrDb)` where `profile_true_fr` uses the true `fr * 60`.
3. `a = analyze(Float64Array.from(x_outer), 48000, profile)`.
4. Assert `a.features.bearing.scores.BPFO.score > a.features.bearing.threshold`.
5. Assert `a.features.bearing.scores.BPFO.score >= a.features.bearing.scores.BPFI.score`.
6. Repeat for inner race: BPFI score > threshold AND BPFI score ≥ BPFO score.

("Ranked first" uses `features.bearing.scores` and `features.bearing.threshold` from the `Analysis` object.)

**Validates: Requirements 3.6, 3.12, 6.1 (P5)**

---

### Property 6: No false alarms (via analyze)

Uses `analyze()` on 6-second healthy ghosts with the 6205 bearing profile.

Across 50 seeded healthy ghosts (seed = 0..49) at SNR ∈ {5, −5, −15} dB (150 total calls):

1. `x = makeHealthy(PROFILE_6205, 48000, 6, seed, { snrDb })`.
2. `a = analyze(Float64Array.from(x), 48000, PROFILE_6205)`.
3. Count cases where `a.features.bearing.scores.BPFO.score > a.features.bearing.threshold` OR `a.features.bearing.scores.BPFI.score > a.features.bearing.threshold`.
4. Total count must be ≤ 1 across all 150 calls.

**Validates: Requirements 3.12, 6.1 (P6)**

---

### Property 7: Registry detector coverage

For each entry in the `registry` exported by `src/detectors/registry.ts`:

1. **Baseline preparation:** `baseline = analyze(makeHealthy(entry.profile, 48000, 6, seed + 1000, { snrDb: 10 }), 48000, entry.profile).features`
2. **Detection test:** `faulty_analysis = analyze(Float64Array.from(entry.ghost(seed, {})), 48000, entry.profile)` → `entry.detector.detect(faulty_analysis, entry.profile, baseline)` must return a non-null `Finding` whose `faultId === entry.detector.id`.
3. **No false positive:** `healthy_analysis = analyze(Float64Array.from(makeHealthy(entry.profile, 48000, 6, seed + 2000, { snrDb: 10 })), 48000, entry.profile)` → `entry.detector.detect(healthy_analysis, entry.profile, baseline)` must return `null`.

Healthy recordings use SNR 10 dB: a noise-free synthetic signal has an envelope spectrum made of rounding noise, which no microphone produces.

When the registry is empty this test passes trivially; it becomes meaningful as detectors are added by `/summon`.

The baseline ensures shaft detectors (which require a healthy fingerprint to judge relative growth) have the reference they need to make a correct null/non-null decision.

**Validates: Requirements 3.16, 6.1 (P7)**

---

### Property 8: Placement robustness

For each registry entry where `entry.detector.family === 'shaft'`: given two healthy ghosts of the same
machine with a gain difference of up to ±6 dB and different seeds, `detect(analysis, profile, baselineFeatures)`
returns `null`. When the registry contains no shaft detectors this test passes trivially.

**Validates: Requirements 6.1 (P8)**

---

### Property 9: Mains-hum honesty

Uses `makeHealthy` with `fundamentalAttenuationDb: 25` (emulating phone microphone roll-off) on a 50 Hz grid.

- True rpm values: {980, 1000, 1350, 1450, 1480, 1500, 2900, 2950, 2970} (each varied ±1 % randomly).
- `snrDb` drawn from [−5, 10].
- Nominal rpm = true rpm × (1 + U(−0.10, 0.10)) (±10 % nominal error).
- `x = makeHealthy(profile, 48000, 6, seed, { snrDb, fundamentalAttenuationDb: 25 })`.
- `result = estimateSpeed(welch(Float64Array.from(x), 48000), nominalHz, 50)`.
- If `result.confidence === 'high'`: assert `|result.speedHz - trueHz| / trueHz < 0.005`.
- If `result.confidence === 'low'`: assert `|result.speedHz - trueHz| / trueHz ≤ max(0.03, nominalRelErr + 0.005)`, where `nominalRelErr = |nominalHz - trueHz| / trueHz`.
  Reason: 'low' means "fall back to the nameplate", so it must never be worse than the nameplate; a 2-pole motor at ~2970 rpm with its 2× inside the masked 100 Hz hum carries no speed information.

**Validates: Requirements 3.9 (hum masking), 6.1 (P9)**

---

### Property 10: Ghost simulator determinism

For any ghost function (`makeHealthy`, `makeImbalance`, `makeMisalignment`, `makeLooseness`,
`makeBearingFault`), any valid `MachineProfile`, and any seed, calling the function twice with identical
arguments returns a byte-identical `Float32Array`.

**Validates: Requirements 4.8**

---

## Error Handling

**Quality gate failures** (`qualityGates` returns a struct with failure indicators):
- `durationS < 8`: the caller (ultimately the UI) surfaces "recording too short".
- `clipped === true`: the caller surfaces the clipping warning.
- `rmsDbfs < -60`: the caller surfaces the quiet warning.
- `analyze()` always runs to completion and returns the quality struct; it does not throw.

**Edge cases in DSP functions:**
- `prom` with an empty or all-NaN window/context returns −99 (never throws).
- `searchScore` with no non-NaN bins in the ±3 % search window: `fStar` is the nearest bin, `score` is
  derived from `prom` which returns −99 — this is a valid "no signal" score.
- `estimateSpeed` with a featureless spectrum (best coarse score < 10): returns nominal speed with
  `confidence: 'low'`. It never throws.
- `cfarThreshold` with zero kept decoys (geometrically impossible given 480 candidates and the 6 %
  guard, but defensively handled): returns 6 (the minimum floor).
- `envelopeSpectrum` with `fs < ~1111 Hz` (all bands dropped after 0.45·fs clipping): returns welch
  of the original signal with `band: [0, 0]` and `kurtosis: 0` as a safe fallback. In practice `fs`
  is always ≥ 22050 Hz.

**localStorage wrapping** (required for all storage calls outside this spec's scope):
All calls to `localStorage` in future UI code must be wrapped in `try/catch`. The DSP and ghost layers
never access `localStorage`.

**TypeScript strict mode:** `strict: true` is enforced across all three tsconfig scopes. No `any`, no
implicit `undefined`, no unchecked array indexing without bounds checks.

---

## Testing Strategy

### Golden property tests (`tests/golden/`)

Ten property tests (P1–P10, where P10 is ghost simulator determinism). All use `fast-check` with:

```ts
const RUNS = Number(process.env.PROPERTY_RUNS ?? 25);
fc.assert(fc.property(arbitrary, test), { numRuns: RUNS, seed: 42 });
```

Fast suite (vitest.config.ts): 5 runs — used by the `npm run check` pre-commit hook.
Full suite (vitest.full.config.ts): 25 runs — run before each commit/push.

Golden files in `tests/golden/` are **write-protected by `guard-golden.mjs`**: if any file changes
since the last commit, `npm run check` exits with code 1. Fix the code, never weaken the test.

P5/P6 use `analyze()` on 6-second ghosts with the 6205 bearing profile and access detection results via `features.bearing.scores` and `features.bearing.threshold`.
P7/P8 import `registry` from `src/detectors/registry.ts` and pass trivially when the registry is empty.

Each test file tag format: `// Feature: dsp-core, Property N: <property text>`

> **P1 property** uses arrays up to 2¹⁶ samples (fast enough for 5 runs in the fast suite). A separate **unit test** in `tests/unit/fft-amplitude.test.ts` checks the round-trip at exactly 2²⁰ samples (this is an example-based test, not a property test, so it runs once regardless of PROPERTY_RUNS).

### Unit tests (`tests/unit/`)

Example-based tests with concrete known values:

**`bearing-kinematics.test.ts`**
- 6205 at 1450 rpm: BPFO within 0.01 Hz of 86.63, BPFI within 0.01 Hz of 130.87,
  BSF within 0.01 Hz of 56.95, FTF within 0.01 Hz of 9.63.

**`fft-amplitude.test.ts`**
- Pure tone of amplitude `A` at `f0`: Welch peak within 10 % of `A · hannSum / 2` where
  `hannSum = Σ hann[n]` for the length-`nper` Hann window (the pipeline never applies an
  amplitude-correction factor).
- `shaftOrderFeatures` with `fr = f0 / k`: `levelDb` ≈ `20 · log10(A · hannSum / 2)` within
  tolerance at order `k`.
- Round-trip at exactly 2²⁰ samples: `max |ifft(fft(x).re, fft(x).im)[n] - x[n]| < 1×10⁻⁹` (example-based, runs once).

**`quality-gates.test.ts`**
- Signal of exactly 8.0 s passes duration gate; 7.9 s fails.
- RMS of −61 dBFS fails quiet gate; −59 dBFS passes.
- 0.09 % clipped samples passes clip gate; 0.11 % fails.

**`welch-segment.test.ts`**
- At `fs = 48000`: `nper = 65536`, `df` within 0.001 Hz of 0.7324 Hz.
- Verify `nextPow2(48000) === 65536`.

### Dual-testing rationale

Unit tests catch concrete numerical bugs and boundary conditions. Property tests verify that universal
invariants hold across the full continuous input space — something example-based tests cannot do. Both
are necessary: unit tests are fast to debug, property tests expose edge cases that no one would manually
construct (e.g., a speed exactly on a hum line, a bearing at the crossover between two candidate bands).
