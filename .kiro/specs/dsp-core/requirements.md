# Requirements Document

## Introduction

This spec covers the foundational layer of BANSHEE: the project scaffold, TypeScript type definitions, all DSP pure functions, the seeded ghost simulator, the demo-sample generator script, and the test suites (golden property tests and unit tests). No UI components, audio-capture code, web worker, detectors, or React pages are in scope.

The analysis pipeline must be implemented exactly as specified in tech.md steps 1–12. Every command must work in Windows PowerShell.

## Glossary

- **BANSHEE**: The machine-fault-diagnosis web application.
- **DSP_Module**: The collection of pure TypeScript functions in `src/dsp/` that perform signal processing. No DOM access; no side effects.
- **Ghost_Simulator**: The seeded, deterministic fault simulator in `src/ghosts/` that synthesises machine-sound signals from a numeric seed.
- **Golden_Suite**: The property-based tests in `tests/golden/` that encode the nine correctness properties from tech.md. These tests must never be weakened.
- **Fast_Suite**: The Vitest configuration in `vitest.config.ts` that sets `PROPERTY_RUNS=5`.
- **Full_Suite**: The Vitest configuration in `vitest.full.config.ts` that sets `PROPERTY_RUNS=25`.
- **Guard_Script**: `scripts/guard-golden.mjs` — exits with code 1 if any file in `tests/golden/` has changed since the last commit.
- **Sample_Script**: `scripts/make-samples.ts` — writes 16-bit PCM WAV demo files and `samples.json` to `public/samples/`.
- **Spectrum**: A `{ f: Float64Array, S: Float64Array, df: number }` object where `f` are frequencies in Hz, `S` are amplitudes, and `df` is the bin spacing.
- **Features**: The small (~1 KB) object extracted from an analysis that is stored as a baseline; it contains `speedHz`, `orders`, optional `bearing` scores, and `recordedAt`.
- **Analysis**: The full output of the analysis pipeline for one recording, including the raw Welch spectrum, envelope spectrum, estimated speed, quality metrics, and `Features`.
- **MachineProfile**: User-supplied machine configuration (name, type, nominal rpm, grid frequency, optional bearing geometry).
- **Bearing**: Bearing geometry parameters (`n`, `dMm`, `DMm`, `phiDeg`, optional `label`).
- **OrderFeature**: One shaft order result with `k` (order number, e.g. 0.5, 1, 1.5 … 10), `levelDb`, and `promDb`.
- **Finding**: The output of one fault detector: `faultId`, `name`, `family`, `score`, `threshold`, `confidence`, `severity`, `evidence`, `explanation`, `action`.
- **Detector**: Interface for a fault detector: `{ id, family, detect(a, m, baseline?) → Finding | null }`.
- **fr**: Shaft rotation frequency in Hz = `rpmNominal / 60`.
- **df**: FFT bin spacing in Hz = `fs / N`.
- **nextPow2**: Smallest power of two ≥ the argument.
- **nper**: Welch segment length = `nextPow2(fs * 1.0)` samples.
- **lineHz**: Mains grid frequency, 50 or 60 Hz.
- **BPFO**: Ball Pass Frequency Outer race.
- **BPFI**: Ball Pass Frequency Inner race.
- **BSF**: Ball Spin Frequency.
- **FTF**: Fundamental Train Frequency (cage frequency).
- **prom**: Peak prominence in dB relative to the local noise floor.
- **searchScore**: Robust score at a candidate frequency that averages the prominence at the candidate and its best harmonic.
- **CFAR**: Constant False Alarm Rate — the adaptive threshold computed from decoy frequencies.
- **d12**: Ratio-based baseline delta `(L_1 − L_2) − (L_1b − L_2b)`.
- **mulberry32**: A deterministic 32-bit PRNG used in the Ghost_Simulator.
- **Box–Muller**: The transform used to convert uniform random numbers into Gaussian samples.

---

## Requirements

### Requirement 1: Project Scaffold

**User Story:** As a developer setting up the BANSHEE codebase from scratch, I want a hand-crafted Vite + React + TypeScript project with all required tooling configured, so that the build, type-check, and test commands all work in Windows PowerShell without a scaffolder running in the repository root.

#### Acceptance Criteria

1. THE Project SHALL contain a `package.json` that declares `vite`, `react`, `react-dom`, `typescript`, `vitest`, `fast-check`, and `tsx` as dependencies or devDependencies.
2. THE Project SHALL contain `vite.config.ts`, `tsconfig.json` (and any project-reference tsconfigs covering `src/`, `tests/`, and `scripts/`), and `index.html` authored by hand without running `npm create vite` or any other scaffolder in the repository root.
3. THE Project SHALL contain `vitest.config.ts` that sets `test.env.PROPERTY_RUNS = '5'` (Fast_Suite).
4. THE Project SHALL contain `vitest.full.config.ts` that sets `test.env.PROPERTY_RUNS = '25'` (Full_Suite).
5. THE Project SHALL define the following npm scripts, each working in Windows PowerShell:
   - `test`: runs the Fast_Suite once (`vitest run` with `vitest.config.ts`)
   - `test:full`: runs the Full_Suite once (`vitest run` with `vitest.full.config.ts`)
   - `test:unit`: runs only `tests/unit/` (`vitest run tests/unit`)
   - `typecheck`: type-checks the entire project using `tsc -b`
   - `guard:golden`: runs the Guard_Script (`node scripts/guard-golden.mjs`)
   - `check`: runs `guard:golden`, then `typecheck`, then `test` in sequence
   - `samples`: runs the Sample_Script (`tsx scripts/make-samples.ts`)
6. THE Project SHALL contain `scripts/guard-golden.mjs` that runs `git diff --name-only -- tests/golden`, and IF any file in `tests/golden/` has changed since the last commit, THEN the Guard_Script SHALL print `"Golden properties are protected: revert tests/golden (git restore tests/golden) and fix the code instead"` and exit with code 1.
7. THE Project SHALL NOT delete, move, or overwrite `.kiro/`, `grimoire/`, `powers/`, `LICENSE`, or `README.md`.
8. WHEN `npm run typecheck` is executed, THE TypeScript_Compiler SHALL report zero errors with `strict: true` enabled.
9. WHEN `npm run check` is executed on an unmodified repository, THE Check_Script SHALL exit with code 0.

---

### Requirement 2: Type Definitions

**User Story:** As a developer implementing DSP and detector code, I want all shared TypeScript types in one file, so that every module in the project uses a single, consistent set of interfaces.

#### Acceptance Criteria

1. THE Project SHALL contain `src/types.ts` that exports exactly the following types (names and shapes must match tech.md precisely):
   - `type LineHz = 50 | 60`
   - `interface Bearing { n: number; dMm: number; DMm: number; phiDeg: number; label?: string }`
   - `interface MachineProfile { id: string; name: string; type: 'motor'|'pump'|'fan'|'gearbox'|'other'; rpmNominal: number; lineHz: LineHz; bearing?: Bearing; blades?: number; teeth?: number }`
   - `interface Spectrum { f: Float64Array; S: Float64Array; df: number }`
   - `interface OrderFeature { k: number; levelDb: number; promDb: number }`
   - `interface Features { speedHz: number; orders: OrderFeature[]; bearing?: { threshold: number; scores: Record<'BPFO'|'BPFI', { score: number; fStar: number }> }; recordedAt: string }`
   - `interface Analysis { fs: number; raw: Spectrum; env: Spectrum & { band: [number, number]; kurtosis: number }; speedHz: number; speedConfidence: 'high'|'low'; quality: { durationS: number; clipped: boolean; rmsDbfs: number }; features: Features }`
   - `interface Evidence { label: string; freqHz: number; promDb: number; deltaDb?: number }`
   - `interface Finding { faultId: string; name: string; family: 'shaft'|'bearing'|'electrical'|'flow'|'gear'; score: number; threshold: number; confidence: number; severity?: 'watch'|'alarm'; evidence: Evidence[]; explanation: string; action: string }`
   - `interface Detector { id: string; family: Finding['family']; detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null }`
2. THE TypeScript_Compiler SHALL accept `src/types.ts` without errors under `strict: true`.
3. THE `src/types.ts` file SHALL contain no implementation code — only type and interface declarations.

---

### Requirement 3: DSP Functions

**User Story:** As a developer building the analysis pipeline, I want pure, well-tested DSP functions in `src/dsp/`, so that the analysis pipeline can run in a web worker and be tested independently of any UI or audio-capture code.

#### Acceptance Criteria

1. THE DSP_Module SHALL export a function `fft(x: Float64Array): { re: Float64Array; im: Float64Array }` that computes the iterative radix-2 complex FFT, zero-padding the input to the next power of two when the input length is not a power of two.
2. THE DSP_Module SHALL export a function `ifft(re: Float64Array, im: Float64Array): Float64Array` that computes the inverse FFT such that `ifft(fft(x).re, fft(x).im)` reconstructs `x` with a maximum absolute error below 1×10⁻⁹ for any input length up to 2²⁰.
3. FOR ALL inputs `x` of length up to 2²⁰, the energy computed from `fft(x)` SHALL equal the energy of `x` within a relative error of 1×10⁻⁶ (Parseval's theorem).
4. THE DSP_Module SHALL export a function `welch(x: Float64Array, fs: number): Spectrum` that applies a Hann window, uses a segment length of `nextPow2(fs * 1.0)` samples, 50 % overlap, averages the power spectra across segments, and returns `S = sqrt(mean power)` and `f` as a `Spectrum`.
5. WHEN `welch` is called with a signal containing a pure tone at frequency `f0 ∈ [20, 0.4·fs]`, THE DSP_Module SHALL return a spectrum whose peak bin is within ±1 bin of `f0`.
6. THE DSP_Module SHALL export a function `envelopeSpectrum(x: Float64Array, fs: number): Spectrum & { band: [number, number]; kurtosis: number }` that:
   a. Evaluates candidate bands `[500,1500]`, `[1000,3000]`, `[2000,5000]`, `[3000,8000]`, `[5000,12000]`, `[8000,18000]` Hz, clipping upper edges to `0.45·fs` and dropping bands narrower than 500 Hz.
   b. Computes the forward FFT of the zero-padded record exactly once and reuses it for all bands (never recomputes the forward FFT per band).
   c. For each band: zeros all bins outside the band, doubles bins 1..N/2−1, zeros negative-frequency bins, applies IFFT to obtain the analytic signal, computes kurtosis of the real part as `E[(v−μ)⁴] / E[(v−μ)²]²`.
   d. Selects the band with the maximum kurtosis, computes the envelope `e = |analytic signal|`, subtracts its mean, and returns `welch(e, fs)` plus the chosen band and its kurtosis.
7. THE DSP_Module SHALL export a NaN-aware function `prom(f: Float64Array, S: Float64Array, f0: number): number` that computes peak prominence in dB using half-width `h = max(0.01·f0, 1.5·df)`, a context window of `[0.75·f0, 1.25·f0]` excluding the peak window, and returns −99 when the window or context is empty or all-NaN.
8. THE DSP_Module SHALL export a function `searchScore(f: Float64Array, S: Float64Array, fp: number): { score: number; fStar: number }` that finds the peak `f*` within `[0.97·fp, 1.03·fp]` and returns `score = (prom(f*) + max(prom(2f*), prom(3f*))) / 2`.
9. THE DSP_Module SHALL export a function `estimateSpeed(raw: Spectrum, nominalHz: number, lineHz: LineHz): { speedHz: number; confidence: 'high' | 'low' }` that:
   a. **Mains-hum masking (internal)**: builds a hum-masked copy of `raw` by setting bins within `±1.5·df` of every hum line `m·2·lineHz` (m = 1, 2, 3 … up to 2000 Hz) to NaN. This masked copy is used only for the coarse and refine steps; `prom` and peak searches on the masked copy are NaN-aware. Features in the rest of the pipeline (shaftOrderFeatures, etc.) use the original unmasked `raw`.
   b. **Coarse search**: grids `g` over `[0.88, 1.13]·nominalHz` with step `df/4`, scoring each `g` as `Σ_{k=1..5} max(prom_masked(k·g) − 6, 0)`. IF the best sum is less than 10, THEN returns the nominal speed with `confidence: 'low'`.
   c. **Parabolic refinement**: for each harmonic k = 1..5, finds the highest non-NaN bin within `k·coarse ± max(0.01·k·coarse, 1.5·df)`, accepts it only if it is a strict local maximum (both neighbours non-NaN and no larger), prominence ≥ 10 dB, and the log-domain parabola is concave (`a − 2b + c < 0`); clamps sub-bin offset `δ` to `[−0.5, 0.5]`; harmonic estimate `= (f[j] + δ·df)/k`.
   d. Returns the prominence-weighted mean of accepted harmonic estimates with `confidence: 'high'`. IF no harmonic qualifies, returns the coarse value with `confidence: 'low'`.

   (The caller does NOT pass a pre-masked spectrum; masking is an internal implementation detail.)
10. THE DSP_Module SHALL export a function `bearingKinematics(profile: Bearing, fr: number): { BPFO: number; BPFI: number; BSF: number; FTF: number }` using the formulas:
    - `c = (dMm / DMm) · cos(phiDeg · π / 180)`
    - `BPFO = n/2 · fr · (1 − c)`
    - `BPFI = n/2 · fr · (1 + c)`
    - `BSF = DMm / (2 · dMm) · fr · (1 − c²)`
    - `FTF = fr / 2 · (1 − c)`
11. FOR ALL valid bearing geometries and shaft frequencies, `BPFO + BPFI` SHALL equal `n · fr` within a relative error of 1×10⁻¹², and `FTF` SHALL equal `BPFO / n` within the same tolerance.
12. THE DSP_Module SHALL export a function `cfarThreshold(env: Spectrum, fr: number, bpfo: number, bpfi: number): number` that:
    a. Builds a `known` set of `k·fr`, `k·BPFO`, `k·BPFI` for k = 1..10.
    b. Generates 480 evenly spaced candidate frequencies between `0.5·min(BPFO,BPFI)` and `1.6·max(BPFO,BPFI)`.
    c. Keeps a candidate `g` only if `|g − kf| > 0.06·kf` AND `|2g − kf| > 0.06·kf` for every `kf` in `known`.
    d. Returns `max(6, 99th-percentile of searchScore(env, g) over kept candidates)`.
13. THE DSP_Module SHALL export a function `shaftOrderFeatures(raw: Spectrum, fr: number): OrderFeature[]` that computes `levelDb` and `promDb` for orders k = 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10.
14. THE DSP_Module SHALL export a function `qualityGates(x: Float64Array, fs: number): { durationS: number; clipped: boolean; rmsDbfs: number }` that:
    - Reports `clipped: true` when more than 0.1 % of samples have `|x| ≥ 0.999`.
    - Reports `rmsDbfs` as `20·log10(rms)`.
    - Signals quality failure when `durationS < 8`, `clipped`, or `rmsDbfs < −60`.
15. THE DSP_Module SHALL export a function `analyze(x: Float64Array, fs: number, profile: MachineProfile): Analysis` that executes tech.md steps 1–12 in order and returns a fully populated `Analysis` object.
16. THE Project SHALL contain `src/detectors/registry.ts` that exports an initially-empty array named `registry` with element type `{ detector: Detector; ghost: (seed: number, options: { gainDb?: number; snrDb?: number }) => Float32Array; profile: MachineProfile }`. This file is the only place detectors and their ghost recipes are registered; it starts empty and is populated later by the `/summon` workflow.
17. WHEN any DSP_Module function is called, THE DSP_Module SHALL NOT access the DOM, perform network requests, or read/write localStorage.
18. WHEN `analyze` is called with a 10-second, 48 kHz signal, THE DSP_Module SHALL complete the computation in under 3 seconds in a typical modern browser worker thread.

---

### Requirement 4: Ghost Simulator

**User Story:** As a developer writing property tests and demo samples, I want a deterministic, seeded ghost simulator in `src/ghosts/`, so that every test run with the same seed produces the identical signal and results are fully reproducible.

#### Acceptance Criteria

1. THE Ghost_Simulator SHALL export a function `mulberry32(seed: number): () => number` that returns a deterministic PRNG; calling it with the same seed SHALL produce the same sequence of values on every run.
2. THE Ghost_Simulator SHALL export a function `gaussian(prng: () => number): number` that uses the Box–Muller transform to produce standard-normal samples.
3. THE Ghost_Simulator SHALL export a function `makeHealthy(profile: MachineProfile, fs: number, durationS: number, seed: number, options?: { gainDb?: number; snrDb?: number; fundamentalAttenuationDb?: number }): Float32Array` that generates the healthy background signal:
   `0.05·sin(2π·fr·t + φ₁) + 0.03·sin(2π·2·fr·t + φ₂) + 0.04·sin(2π·2·lineHz·t)` plus Gaussian noise at the specified SNR, then scales the whole signal by `10^(gainDb/20)`. WHEN `fundamentalAttenuationDb` is provided (default 0), THE Ghost_Simulator SHALL multiply the 1× component amplitude by `10^(−fundamentalAttenuationDb/20)` before summing. This option is used by P9 (25 dB attenuation) to emulate phone-microphone roll-off at low frequencies. All other ghost functions that call makeHealthy internally SHALL forward `fundamentalAttenuationDb` from their own options to makeHealthy.
4. THE Ghost_Simulator SHALL export a function `makeImbalance(profile: MachineProfile, fs: number, durationS: number, seed: number, A: number, options?: { gainDb?: number; snrDb?: number }): Float32Array` that adds `A` (in phase) to the 1× amplitude relative to the healthy background.
5. THE Ghost_Simulator SHALL export a function `makeMisalignment(profile: MachineProfile, fs: number, durationS: number, seed: number, A: number, options?: { gainDb?: number; snrDb?: number }): Float32Array` that adds `A` (in phase) to the 2× amplitude relative to the healthy background.
6. THE Ghost_Simulator SHALL export a function `makeLooseness(profile: MachineProfile, fs: number, durationS: number, seed: number, options?: { gainDb?: number; snrDb?: number }): Float32Array` that raises 1× and 2× by independent uniform draws from `[0.02, 0.08]`, adds orders k = 3..10 each with amplitude from `[0.02, 0.08]` and a random phase, and adds `0.04·sin(2π·0.5·fr·t)`.
7. THE Ghost_Simulator SHALL export a function `makeBearingFault(profile: MachineProfile, fs: number, durationS: number, seed: number, faultType: 'BPFO' | 'BPFI', fRes: number, snrDb: number, options?: { gainDb?: number; fundamentalAttenuationDb?: number }): Float32Array` that:
   a. First generates the healthy background by calling `makeHealthy(profile, fs, durationS, seed, { gainDb: 0, snrDb: Infinity, fundamentalAttenuationDb: options?.fundamentalAttenuationDb ?? 0 })` (noiseless; noise is added in step d).
   b. Generates bearing impacts at the fault frequency with 1 % slip jitter: interval `= (1/fFault) · (1 + N(0, 0.01))`.
   c. Each impact excites a resonance: `ring(t) = exp(−ζ·2π·fRes·t) · sin(2π·fRes·t)`, `ζ = 0.05`, ring length 10 ms. For BPFI: multiplies each impact amplitude by `0.6 + 0.4·cos(2π·fr·t_i)`.
   d. Adds the impact signal ON TOP of the healthy background (not replacing it).
   e. Adds Gaussian noise with power `P_ref / 10^(snrDb/10)`, where `P_ref` is the power of the impact signal (or 0.0105 if the impact signal has zero power — which cannot happen for a bearing fault but is a safe fallback).
   f. Scales the whole composite signal by `10^(gainDb/20)`.
8. WHEN the Ghost_Simulator is called with the same seed, profile, and options, THE Ghost_Simulator SHALL return the byte-identical `Float32Array` on every call.
9. THE Ghost_Simulator SHALL NOT access the DOM, perform network requests, or read/write localStorage.

---

### Requirement 5: Demo Sample Generator

**User Story:** As a developer preparing a demo for judges, I want a script that generates WAV files and a manifest, so that judges can run a full diagnosis without a real machine.

#### Acceptance Criteria

1. THE Sample_Script SHALL be located at `scripts/make-samples.ts` and runnable via `tsx scripts/make-samples.ts`.
2. WHEN executed, THE Sample_Script SHALL write the following files to `public/samples/`:
   - `outer-race.wav`: 10-second, 48 kHz, mono, 16-bit PCM WAV — bearing outer race fault on a 6205 bearing at 1450 rpm.
   - `inner-race.wav`: 10-second, 48 kHz, mono, 16-bit PCM WAV — bearing inner race fault on a 6205 bearing at 1450 rpm.
   - `healthy-baseline.wav`: healthy ghost for the imbalance/misalignment pairs at 1450 rpm.
   - `imbalanced.wav`: imbalanced ghost at 1450 rpm.
   - `misaligned.wav`: misaligned ghost at 1450 rpm.
3. WHEN executed, THE Sample_Script SHALL write `public/samples/samples.json` containing an array of objects, each with fields: `file` (filename), `title` (human-readable label), `machineProfile` (a `MachineProfile` object), `isBaseline` (boolean), `simulated` (boolean, always `true` for generated samples), and `baseline` (the filename of the healthy recording to compare against, or `null` if none). `imbalanced.wav` and `misaligned.wav` SHALL set `"baseline": "healthy-baseline.wav"`; bearing fault files and `healthy-baseline.wav` itself SHALL set `"baseline": null`.
4. THE Sample_Script SHALL use only the Ghost_Simulator and the WAV-encoding logic — no audio-capture APIs, no DOM access.
5. WHEN a file already exists at a target path, THE Sample_Script SHALL overwrite it.
6. IF `public/samples/` does not exist, THEN THE Sample_Script SHALL create it.

---

### Requirement 6: Test Suites

**User Story:** As a developer maintaining correctness guarantees, I want a golden property test suite that can never be silently weakened, plus a fast unit test suite, so that every commit is verified against both the invariants from tech.md and concrete numerical examples.

#### Acceptance Criteria

1. THE Golden_Suite SHALL contain exactly nine property tests in `tests/golden/`, one for each of the following invariants from tech.md:
   - **P1 — FFT round-trip**: FOR ALL `x` of random length, `ifft(fft(x))` reconstructs `x` with max absolute error < 1×10⁻⁹; Parseval holds within 1×10⁻⁶ relative error.
   - **P2 — Welch peak localization**: FOR ALL pure tones at random `f ∈ [20, 0.4·fs]`, the Welch spectrum peak is within ±1 bin of `f`.
   - **P3 — Bearing kinematic identities**: FOR ALL valid bearing geometries and `fr`, `BPFO + BPFI = n·fr` and `FTF = BPFO / n` within relative error 1×10⁻¹².
   - **P4 — Speed estimation accuracy**: FOR ALL harmonic series with fundamental attenuated up to 30 dB and nominal speed within ±10 % of truth, `estimateSpeed` returns `confidence: 'high'` and a value within ±0.5 % of truth.
   - **P5 — Bearing fault detection (DSP level)**: FOR ALL random `fr ∈ [10, 50]` Hz, `fRes ∈ [2.5, 7]` kHz, SNR ≥ −10 dB, nominal speed error ≤ 3 %: for an outer-race ghost, `searchScore(env, BPFO).score > cfarThreshold` AND `searchScore(env, BPFO).score ≥ searchScore(env, BPFI).score`; for an inner-race ghost, `searchScore(env, BPFI).score > cfarThreshold` AND `searchScore(env, BPFI).score ≥ searchScore(env, BPFO).score`. ("ranked first" is defined purely at the DSP/score level — no detector objects are required.)
   - **P6 — No false alarms (DSP level)**: ACROSS 50 seeded healthy ghosts at SNR ∈ {5, −5, −15} dB, the total number of cases where `max(searchScore(env, BPFO).score, searchScore(env, BPFI).score) > cfarThreshold` SHALL be at most 1.
   - **P7 — Registry detector coverage**: FOR EACH entry in the `registry` exported by `src/detectors/registry.ts`: `entry.detector.detect(analysis, entry.profile)` SHALL return a non-null Finding when `analysis` is produced from `entry.ghost(seed, {})`, AND `entry.detector.detect(analysis, entry.profile)` SHALL return null for a healthy ghost. WHEN the registry is empty this test passes trivially; it becomes meaningful as detectors are added by `/summon`.
   - **P8 — Placement robustness (registry-based)**: FOR EACH entry in the `registry` whose `entry.detector.family === 'shaft'`: given two healthy ghosts of the same machine with a gain difference of up to ±6 dB and different seeds, `entry.detector.detect(analysis, entry.profile, baselineFeatures)` SHALL return null. WHEN the registry is empty (no shaft detectors yet) this test passes trivially.
   - **P9 — Mains-hum honesty**: FOR ALL machines at 980–2970 rpm on a 50 Hz grid with 1× attenuated 25 dB and 100 Hz hum present, every `'high'` estimate is within ±0.5 % and every `'low'` estimate satisfies `|error| ≤ max(3 %, nominal error + 0.5 %)` of the true speed, where nominal error = |nominalHz − trueHz| / trueHz (`'low'` means "fall back to the nameplate"; a 2-pole motor at ~2970 rpm with its 2× inside the masked 100 Hz hum carries no speed information, so the nameplate fallback is the honest answer).
2. WHEN any file in `tests/golden/` has been modified since the last commit, THE Guard_Script SHALL exit with code 1.
3. THE Golden_Suite SHALL use `{ numRuns: PROPERTY_RUNS, seed: 42 }` where `PROPERTY_RUNS` is read from `process.env.PROPERTY_RUNS` with a default of 25; in the Fast_Suite this is 5 runs; in the Full_Suite this is 25 runs.
4. THE Unit_Suite SHALL contain tests in `tests/unit/` covering:
   - 6205 bearing at 1450 rpm: computed BPFO within 0.01 Hz of 86.63 Hz, BPFI within 0.01 Hz of 130.87 Hz, BSF within 0.01 Hz of 56.95 Hz, FTF within 0.01 Hz of 9.63 Hz.
   - FFT amplitude via Welch: for a pure tone of amplitude `A` at frequency `f0`, the Welch peak value SHALL be within 10 % of `A · sum(hann_window) / 2`, where `hann_window` is the length-`nper` Hann window (this is the unnormalized expectation of our pipeline which never applies an amplitude-correction factor). Also verify that `shaftOrderFeatures` computes `levelDb` for order k as `20·log10(max S within k·fr ± max(0.01·k·fr, 1.5·df))` on the unmasked Welch spectrum.
   - Quality gate: a signal of exactly 8.0 s passes; a signal of 7.9 s fails the duration gate; an RMS below −60 dBFS fails the quiet gate; a signal with more than 0.1 % clipped samples fails the clipping gate.
   - Welch segment length: at `fs = 48000`, `nper = 65536`; `df ≈ 0.73 Hz` (within 0.001 Hz).
5. WHEN `npm run test` is executed, THE Fast_Suite SHALL complete all property tests and unit tests and exit with code 0 on a correct implementation.
6. WHEN `npm run test:full` is executed, THE Full_Suite SHALL run 25 property iterations per test and exit with code 0 on a correct implementation.
7. THE Golden_Suite tests SHALL NOT be weakened (tolerances tightened or test logic changed) to make failing code pass — the code must be fixed instead.
