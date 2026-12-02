# Implementation Plan: dsp-core

## Overview

Build the foundational layer of BANSHEE from scratch: project scaffold, shared TypeScript types, all pure DSP functions, the seeded ghost simulator, the demo-sample generator script, the empty detector registry, and the full test suite (nine golden property tests plus unit tests). No UI, no audio-capture code, no React pages, no fault detectors.

Every command must work in Windows PowerShell. No scaffolders run in the repository root.

## Tasks

- [x] 1. Create project scaffold
  - Author `package.json` by hand with `vite`, `react`, `react-dom`, `typescript`, `vitest`, `fast-check`, `tsx`, `@types/node` as dependencies or devDependencies
  - Add `vite.config.ts`, `index.html`, `src/main.tsx` stub (minimum needed for Vite to resolve)
  - Author four tsconfig files: `tsconfig.json` (references only), `tsconfig.src.json` (noEmit, strict), `tsconfig.tests.json` (noEmit, vitest/globals, references src), `tsconfig.scripts.json` (noEmit, node types, references src); all use `tsBuildInfoFile` under `node_modules/.tmp/`
  - Author `vitest.config.ts` with `PROPERTY_RUNS: '5'` and `exclude: ['**/node_modules/**','**/dist/**']`
  - Author `vitest.full.config.ts` with `PROPERTY_RUNS: '25'` and same excludes
  - Add npm scripts: `test`, `test:full`, `test:unit`, `typecheck`, `guard:golden`, `check`, `samples`
  - Author `scripts/guard-golden.mjs`: `execSync('git diff --name-only -- tests/golden')`; if output non-empty → print the protected-properties message and `process.exit(1)`
  - Create empty placeholder directories: `src/dsp/`, `src/ghosts/`, `src/detectors/`, `tests/golden/`, `tests/unit/`, `public/samples/`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9_

- [x] 2. Define shared TypeScript types
  - Author `src/types.ts` with the exact interfaces from tech.md: `LineHz`, `Bearing`, `MachineProfile`, `Spectrum`, `OrderFeature`, `Features`, `Analysis`, `Evidence`, `Finding`, `Detector`
  - No implementation code — only type and interface declarations
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 3. Implement FFT primitives
  - [x] 3.1 Implement `src/dsp/fft.ts`
    - `nextPow2(n)`: smallest power of two ≥ n
    - `fft(x: Float64Array)`: iterative Cooley-Tukey DIT — zero-pad to `nextPow2`, bit-reversal permutation, butterfly passes; return `{ re, im }`
    - `ifft(re, im)`: conjugate-trick inverse — negate im, forward fft, negate im output, divide by N, return real part only
    - `ifftComplex(re, im)`: same as ifft but return `{ re, im }` (full complex result); used by `envelopeSpectrum`
    - _Requirements: 3.1, 3.2, 3.3_

  - [x] 3.2 Write property test P1 — FFT round-trip and Parseval
    - File: `tests/golden/p1-fft-roundtrip.test.ts`
    - **Property 1: FFT round-trip** — `max |ifft(fft(x).re, fft(x).im)[n] − x[n]| < 1e-9`; Parseval `Σ|X[k]|²/N ≈ Σx[n]²` within 1e-6
    - Arrays up to 2¹⁶; `{ numRuns: RUNS, seed: 42 }`
    - **Validates: Requirements 3.2, 3.3**

- [x] 4. Implement Welch amplitude spectrum
  - [x] 4.1 Implement `src/dsp/welch.ts`
    - `welch(x, fs)`: `nper = nextPow2(Math.round(fs * 1.0))`, `hop = nper/2`, Hann window; full segments only (`s + nper <= x.length`); `accum[k] += re[k]² + im[k]²` (no division by nper inside loop); `S[k] = sqrt(accum[k]/nseg)`; if signal shorter than nper, use one padded segment; return `Spectrum` with `df = fs/nper`
    - _Requirements: 3.4, 3.5_

  - [x] 4.2 Write property test P2 — Welch peak localization
    - File: `tests/golden/p2-welch-peak.test.ts`
    - **Property 2: Welch peak localization** — pure tone at random `f0 ∈ [20, 0.4·fs]`, peak within ±1 bin of `f0`
    - **Validates: Requirements 3.5**

- [x] 5. Implement envelope spectrum
  - [x] 5.1 Implement `src/dsp/envelope.ts`
    - `envelopeSpectrum(x, fs)`: compute forward FFT of zero-padded record ONCE; candidate bands `[500,1500],[1000,3000],[2000,5000],[3000,8000],[5000,12000],[8000,18000]`; clip upper edges to `0.45·fs`; drop bands narrower than 500 Hz; for each band: copy spectrum, zero outside band, double bins 1..N/2−1, zero negative-freq bins, `ifftComplex`, trim to `x.length`; kurtosis = `mean(v⁴)/mean(v²)²` on centered `Re(a)`; best band: `e = sqrt(re²+im²)`, subtract mean; return `welch(e, fs)` merged with `{ band, kurtosis }`
    - _Requirements: 3.6_

- [x] 6. Implement prominence and search score
  - [x] 6.1 Implement `src/dsp/prominence.ts`
    - `prom(f, S, f0)`: `h = max(0.01·f0, 1.5·df)`; peak = NaN-aware max in `[f0−h, f0+h]`; floor = NaN-aware median of context `[0.75·f0, 1.25·f0]` excluding peak window; return `20·log10(peak/floor)`; return −99 for empty or all-NaN windows
    - `searchScore(f, S, fp)`: `f* = NaN-aware argmax in [0.97·fp, 1.03·fp]`; `score = (prom(f*) + max(prom(2f*), prom(3f*))) / 2`; return `{ score, fStar }`
    - _Requirements: 3.7, 3.8_

- [x] 7. Implement speed estimation
  - [x] 7.1 Implement `src/dsp/speed.ts`
    - `estimateSpeed(raw, nominalHz, lineHz)`: internal hum masking — NaN bins within `±1.5·df` of `m·2·lineHz` for m=1,2,… while ≤2000 Hz; coarse grid over `[0.88, 1.13]·nominalHz` step `df/4`, score = `Σ_{k=1..5} max(prom_masked(k·g)−6, 0)`; if best score < 10 → return `{ speedHz: nominalHz, confidence: 'low' }`; parabolic refinement: for k=1..5 find non-NaN local maximum, check concavity (`den = a−2b+c < 0`), clamp `δ ∈ [−0.5, 0.5]`, require prom ≥ 10 dB; prominence-weighted mean → `confidence: 'high'`; if no harmonic qualifies → return coarse with `'low'`
    - _Requirements: 3.9_

  - [x] 7.2 Write property test P4 — speed estimation accuracy
    - File: `tests/golden/p4-speed-accuracy.test.ts`
    - **Property 4: Speed estimation accuracy** — harmonic series with fundamental attenuated up to 30 dB, nominal ±10% of truth; `estimateSpeed` returns `'high'` and within ±0.5% of truth
    - **Validates: Requirements 3.9**

  - [x]* 7.3 Write property test P9 — mains-hum honesty
    - File: `tests/golden/p9-hum-honesty.test.ts`
    - **Property 9: Mains-hum honesty** — `makeHealthy` with `fundamentalAttenuationDb:25`; rpm ∈ {980,1000,1350,1450,1480,1500,2900,2950,2970} ±1%; snrDb ∈ [−5,10]; nominal ±10%; `'high'` → within ±0.5%, `'low'` → within max(3%, nominal error + 0.5%)
    - **Validates: Requirements 3.9 (hum masking), 6.1 (P9)**

- [x] 8. Implement bearing kinematics
  - [x] 8.1 Implement `src/dsp/kinematics.ts`
    - `bearingKinematics(profile, fr)`: `c = (dMm/DMm)·cos(phiDeg·π/180)`; `BPFO = n/2·fr·(1−c)`, `BPFI = n/2·fr·(1+c)`, `BSF = DMm/(2·dMm)·fr·(1−c²)`, `FTF = fr/2·(1−c)`; return `{ BPFO, BPFI, BSF, FTF }`
    - _Requirements: 3.10, 3.11_

  - [x]* 8.2 Write property test P3 — bearing kinematic identities
    - File: `tests/golden/p3-bearing-identities.test.ts`
    - **Property 3: Bearing kinematic identities** — random bearing geometry and `fr`; `BPFO+BPFI = n·fr` and `FTF = BPFO/n` within 1e-12
    - **Validates: Requirements 3.11**

- [x] 9. Implement CFAR threshold
  - [x] 9.1 Implement `src/dsp/cfar.ts`
    - `cfarThreshold(env, fr, bpfo, bpfi)`: `known` = `{k·fr, k·bpfo, k·bpfi : k=1..10}`; 480 evenly spaced candidates in `[0.5·min(bpfo,bpfi), 1.6·max(bpfo,bpfi)]`; keep `g` only if `|g−kf| > 0.06·kf` AND `|2g−kf| > 0.06·kf` for all `kf` in known; `threshold = max(6, 99th-percentile of searchScore scores)`; return 6 if no candidates remain
    - _Requirements: 3.12_

- [x] 10. Implement shaft order features and quality gates
  - [x] 10.1 Implement `src/dsp/orders.ts`
    - `shaftOrderFeatures(raw, fr)`: orders k = [0.5,1,1.5,2,2.5,3,4,5,6,7,8,9,10]; `levelDb = 20·log10(max raw.S in k·fr ± max(0.01·k·fr, 1.5·df))` on unmasked raw; `promDb = prom(raw.f, raw.S, k·fr)`; return `OrderFeature[]`
    - _Requirements: 3.13_

  - [x] 10.2 Implement `src/dsp/quality.ts`
    - `qualityGates(x, fs)`: `durationS = x.length/fs`; `clipped = (count |x[i]|≥0.999)/x.length > 0.001`; `rmsDbfs = 20·log10(sqrt(mean(x²)))`; return struct unconditionally; never throw
    - _Requirements: 3.14_

- [x] 11. Implement full analysis pipeline and DSP index
  - [x] 11.1 Implement `src/dsp/analyze.ts`
    - `analyze(x, fs, profile)`: subtract mean → `qualityGates` → `welch` → `envelopeSpectrum` → `estimateSpeed` → `bearingKinematics` (if bearing present) → `shaftOrderFeatures` → `cfarThreshold` → `searchScore(BPFO)` + `searchScore(BPFI)` → assemble and return `Analysis`
    - _Requirements: 3.15_

  - [x] 11.2 Author `src/dsp/index.ts` re-exporting all public functions from the dsp modules
    - _Requirements: 3.1 – 3.15_

- [x] 12. Checkpoint — verify DSP layer
  - Ensure all tests pass, ask the user if questions arise.

- [x] 13. Create empty detector registry
  - Author `src/detectors/registry.ts`: export `RegistryEntry` interface (`{ detector, ghost, profile }`) and an empty `registry: RegistryEntry[]` array; import types from `../types`
  - _Requirements: 3.16_

- [x] 14. Implement ghost simulator — PRNG and healthy signal
  - [x] 14.1 Implement `src/ghosts/prng.ts`
    - `mulberry32(seed)`: xorshift closure; same seed → same sequence; return float in [0,1)
    - `gaussian(prng)`: Box-Muller transform; return standard-normal sample
    - _Requirements: 4.1, 4.2_

  - [x] 14.2 Implement `src/ghosts/healthy.ts`
    - `makeHealthy(profile, fs, durationS, seed, options?)`: draw φ1,φ2 from `mulberry32(seed)`; `att1 = 10^(−fundamentalAttenuationDb/20)`; signal = `att1·0.05·sin(2π·fr·t+φ1) + 0.03·sin(2π·2·fr·t+φ2) + 0.04·sin(2π·2·lineHz·t)`; if `snrDb < Infinity` add Gaussian noise with `σ = sqrt(0.0105/10^(snrDb/10))`; scale by `10^(gainDb/20)`; return `Float32Array`
    - _Requirements: 4.3_

- [x] 15. Implement fault ghost functions
  - [x] 15.1 Implement `src/ghosts/imbalance.ts`
    - `makeImbalance(profile, fs, durationS, seed, A, options?)`: same PRNG seed as `makeHealthy`; add `A·sin(2π·fr·t+φ1)` to 1× in phase; forward `gainDb`, `snrDb` to noise
    - _Requirements: 4.4_

  - [x] 15.2 Implement `src/ghosts/misalignment.ts`
    - `makeMisalignment(profile, fs, durationS, seed, A, options?)`: add `A·sin(2π·2·fr·t+φ2)` to 2× in phase
    - _Requirements: 4.5_

  - [x] 15.3 Implement `src/ghosts/looseness.ts`
    - `makeLooseness(profile, fs, durationS, seed, options?)`: draw amplitudes for 1×,2×,orders 3–10 from U(0.02,0.08) and random phases from `mulberry32(seed)`; add `0.04·sin(2π·0.5·fr·t)`
    - _Requirements: 4.6_

  - [x] 15.4 Implement `src/ghosts/bearing.ts`
    - `makeBearingFault(profile, fs, durationS, seed, faultType, fRes, snrDb, options?)`: background = `makeHealthy(gainDb:0, snrDb:Infinity, fundamentalAttenuationDb)`; impact train with 1% slip jitter using `mulberry32(seed+1)`; ring = `exp(−ζ·2π·fRes·t)·sin(2π·fRes·t)`, ζ=0.05, 10 ms; BPFI amplitude modulation `0.6+0.4·cos(2π·fr·t_i)`; `P_ref = mean(impacts²)` or 0.0105; add impacts + noise; apply gain
    - _Requirements: 4.7_

  - [x] 15.5 Author `src/ghosts/index.ts` re-exporting all ghost functions
    - _Requirements: 4.1 – 4.8_

- [x] 16. Implement demo sample generator script
  - Author `scripts/make-samples.ts`: import ghost functions and `node:fs`; define PRESET_6205 and MOTOR_PROFILE; `mkdirSync('public/samples', { recursive: true })`; generate and write `outer-race.wav`, `inner-race.wav`, `healthy-baseline.wav`, `imbalanced.wav`, `misaligned.wav` as 48 kHz mono 16-bit PCM WAV (44-byte RIFF header + Int16 LE data); write `samples.json` with `file`, `title`, `machineProfile`, `isBaseline`, `simulated:true`, `baseline` fields; `imbalanced.wav` and `misaligned.wav` set `baseline:'healthy-baseline.wav'`; others set `baseline:null`
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [x] 17. Write unit tests
  - [x] 17.1 Write `tests/unit/bearing-kinematics.test.ts`
    - 6205 at 1450 rpm: BPFO within 0.01 Hz of 86.63, BPFI of 130.87, BSF of 56.95, FTF of 9.63
    - _Requirements: 6.4_

  - [x] 17.2 Write `tests/unit/fft-amplitude.test.ts`
    - Pure tone amplitude A at f0: Welch peak within 10% of `A·hannSum/2`
    - `shaftOrderFeatures` `levelDb` ≈ `20·log10(A·hannSum/2)` at order k
    - 2²⁰-sample round-trip: `max |ifft(fft(x))−x| < 1e-9` (example-based, runs once)
    - _Requirements: 6.4_

  - [x] 17.3 Write `tests/unit/quality-gates.test.ts`
    - 8.0 s passes duration gate; 7.9 s fails
    - RMS −61 dBFS fails quiet gate; −59 dBFS passes
    - 0.09% clipped samples passes; 0.11% fails
    - _Requirements: 6.4_

  - [x] 17.4 Write `tests/unit/welch-segment.test.ts`
    - At fs=48000: `nper=65536`; `df` within 0.001 Hz of 0.7324 Hz; `nextPow2(48000)===65536`
    - _Requirements: 6.4_

- [x] 18. Write golden property tests
  - [x] 18.1 Write `tests/golden/p5-bearing-detection.test.ts`
    - **Property 5: Bearing fault detection** — `analyze()` on 6-second 48 kHz outer/inner race ghosts (6205, nominal ±3%); `features.bearing.scores.BPFO.score > threshold` AND ≥ BPFI score (outer); vice versa (inner)
    - **Validates: Requirements 3.6, 3.12, 6.1 (P5)**

  - [x] 18.2 Write `tests/golden/p6-false-alarms.test.ts`
    - **Property 6: No false alarms** — 50 seeds × 3 SNR levels; `analyze()` on 6-second healthy ghosts; total bearing threshold crossings from `features.bearing` ≤ 1
    - **Validates: Requirements 3.12, 6.1 (P6)**

  - [x] 18.3 Write `tests/golden/p7-registry-coverage.test.ts`
    - **Property 7: Registry detector coverage** — for each registry entry: baseline from `analyze(makeHealthy(…seed+1000)).features`; detect on faulty analysis → non-null Finding with correct faultId; detect on healthy → null; passes trivially when registry is empty
    - **Validates: Requirements 3.16, 6.1 (P7)**

  - [x] 18.4 Write `tests/golden/p8-placement-robustness.test.ts`
    - **Property 8: Placement robustness** — for each shaft-family registry entry: healthy ghost with ±6 dB gain change and different seed → `detect` returns null; passes trivially when registry is empty
    - **Validates: Requirements 6.1 (P8)**

  - [x] 18.5 Write `tests/golden/p10-ghost-determinism.test.ts`
    - **Property 10: Ghost simulator determinism** — for each ghost function, same seed + same arguments → byte-identical `Float32Array`
    - **Validates: Requirements 4.8**

- [x] 19. Final checkpoint — run full check
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- P1–P4 and P9 property tests are created alongside their corresponding DSP implementation tasks (tasks 3, 4, 7) so failures surface immediately
- P5–P8 and P10 require both the DSP and ghost layers to be complete; they are grouped in task 18
- Unit tests in task 17 have no cross-dependencies and can be written in parallel with one another
- `scripts/guard-golden.mjs` requires a git repository to be initialized — the repository already exists in the workspace
- `tsc -b` uses project references; never run `tsc --noEmit` at the root (it checks nothing)
- npm scripts chain with `&&` inside `package.json` (safe on Windows/cmd.exe); terminal commands use `npm run` instead

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2", "4.1"] },
    { "id": 4, "tasks": ["4.2", "5.1"] },
    { "id": 5, "tasks": ["6.1"] },
    { "id": 6, "tasks": ["7.1", "8.1", "9.1", "10.1", "10.2"] },
    { "id": 7, "tasks": ["7.2", "7.3", "8.2", "11.1"] },
    { "id": 8, "tasks": ["11.2"] },
    { "id": 9, "tasks": ["12"] },
    { "id": 10, "tasks": ["13", "14.1"] },
    { "id": 11, "tasks": ["14.2"] },
    { "id": 12, "tasks": ["15.1", "15.2", "15.3", "15.4"] },
    { "id": 13, "tasks": ["15.5"] },
    { "id": 14, "tasks": ["16"] },
    { "id": 15, "tasks": ["17.1", "17.2", "17.3", "17.4"] },
    { "id": 16, "tasks": ["18.1", "18.2", "18.3", "18.4", "18.5"] },
    { "id": 17, "tasks": ["19"] }
  ]
}
```
