---
inclusion: always
---

# Tech

## Stack
- Vite + React + TypeScript (strict). Static site, no backend, no paid APIs, no API keys.
- Canvas for the live spectrogram; SVG for spectrum/evidence charts (no chart libraries).
- DSP runs in a **Web Worker** (`src/workers/analyze.worker.ts`) so the UI never freezes.
- Tests: Vitest + fast-check (property-based). Deploy: Vercel or Netlify. License: MIT.
- Persistence: localStorage for machine cards, baselines and history. A baseline stores only the small `Features`
  object (speed, order levels/prominences, bearing scores — about 1 KB), never raw audio or full spectra.
  Wrap every storage call in try/catch.
- Privacy: all analysis runs on the device; audio never leaves the phone. Say so in the UI.
- UI language: English (submission materials must be in English).

## Audio capture (browser)
- `getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } })`.
  Processing filters must be off, otherwise the phone deletes exactly the sounds we need.
- Create the AudioContext on a user gesture; always read the **actual** `ctx.sampleRate` (never assume 48000).
- Capture raw samples with an AudioWorklet (128-sample chunks posted to the main thread), record 10 s by default.
- Live spectrogram: AnalyserNode, fftSize 4096, smoothingTimeConstant 0, log-frequency axis 20 Hz – 20 kHz.
- File upload: `decodeAudioData`, mix to mono.
- Quality gates before analysis: length ≥ 8 s for full diagnosis; clipping if > 0.1 % of samples have |x| ≥ 0.999
  ("too loud, move the phone back"); too quiet if RMS < −85 dBFS ("move closer").
  Why −85: with autoGainControl off, an iPhone delivers about −70…−50 dBFS on a machine housing (measured: −67.1 dBFS
  on a running fan with a working microphone). The analysis is prominence-based, so these levels are fine; −60 rejected
  good recordings. True silence is a separate guard: if the peak |x| of the whole recording is below 1e-6 the microphone
  sent nothing ("My ears are blocked: the microphone sent only silence. Close other apps that use the microphone and try
  again, or upload a Voice Memo.") and no analysis runs.
- Requires HTTPS (Vercel/Netlify provide it). iOS Safari: resume the AudioContext inside the tap handler.

## Analysis pipeline — implement EXACTLY this (validated in a prototype)
All functions pure, in `src/dsp/`, no DOM. Input: mono `Float32Array x`, sample rate `fs`, `MachineProfile`.

1. **Pre-processing**: subtract the mean.
2. **FFT**: iterative radix-2 complex FFT + inverse; zero-pad to the next power of two when needed.
3. **Welch amplitude spectrum** `welch(x, fs)`: Hann window, segment length `nper = nextPow2(fs * 1.0)`
   (65536 at 48 kHz, df ≈ 0.73 Hz), 50 % overlap, average the power spectra, return `S = sqrt(P)` and freqs `f`.
4. **Envelope spectrum** `envelopeSpectrum(x, fs)` (for bearing faults):
   - Candidate bands (Hz): [500,1500], [1000,3000], [2000,5000], [3000,8000], [5000,12000], [8000,18000];
     clip upper edges to 0.45·fs, drop bands narrower than 500 Hz.
   - Compute the forward FFT of the zero-padded record ONCE and reuse it for every band (performance).
   - For each band: copy that spectrum, zero all bins outside the band, double bins 1..N/2−1, zero the
     negative-frequency bins, inverse FFT → analytic signal `a(t)` (trim padding).
     Band score = kurtosis of `Re(a)`: `E[(v−μ)^4] / E[(v−μ)^2]^2`.
   - Pick the band with maximum kurtosis. Envelope `e = |a|`, subtract its mean.
   - Return `welch(e, fs)` plus the chosen band and its kurtosis.
5. **Peak prominence (dB)** `prom(f, S, f0)`: half-width `h = max(0.01·f0, 1.5·df)`; `peak = max S` in
   `[f0−h, f0+h]`; context = bins in `[0.75·f0, 1.25·f0]` excluding that window; `floor = median(context)`;
   `prom = 20·log10(peak/floor)`. Empty window or context → −99.
6. **Search score** `searchScore(f, S, fp)` (robust to ±3 % speed error): `f* = argmax S` within
   `[0.97·fp, 1.03·fp]`; `score = (prom(f*) + max(prom(2f*), prom(3f*))) / 2`. Return `{ score, fStar }`.
7. **Speed estimation** `estimateSpeed(raw, nominalHz, lineHz)` (re-validated after two bugs were found; follow exactly):
   - **Mains-hum masking:** make a copy of the raw spectrum in which bins within `±1.5·df` of every hum line
     `m·2·lineHz` (100, 200, 300 … Hz on a 50 Hz grid, up to 2 kHz) are marked missing (NaN). `prom` and the peak
     search must ignore missing bins (NaN-aware max/median; all-missing window or context → −99). Use this masked
     copy ONLY for speed estimation; features in step 10 use the unmasked spectrum.
     (Without masking, a phone-like 1450 rpm recording read 1468 rpm because 4× ≈ 97 Hz was pulled toward 100 Hz.)
   - **Coarse:** grid-search `g` over `[0.88, 1.13]·nominalHz` (covers a nominal that is up to 10 % off in either
     direction) with step `df/4`, maximize `Σ_{k=1..5} max(prom(k·g) − 6, 0)`. The −6 dB offset stops noise-level
     bumps from adding up (without it, a machine with a single strong harmonic was sometimes estimated 4.6 % off).
     A harmonic only counts if the strongest bin in its `prom` window is a true local maximum (otherwise the window
     is just catching the slope of a peak outside it, and a wrong `g` borrows that peak's prominence — found by P9:
     4 % error on a spectrum with only 1× and 2×).
     If the best sum < 10 → return the nominal speed, `confidence: 'low'`.
   - **Refine:** for each harmonic k = 1..5: `j` = max non-missing bin within `k·coarse ± max(0.01·k·coarse, 1.5·df)`.
     Use it only if `j` is a true local maximum (`S[j] ≥ S[j−1]` and `S[j] ≥ S[j+1]`, neighbours not missing),
     `prom ≥ 10 dB`, and the parabola is concave: `a,b,c = ln S[j−1], ln S[j], ln S[j+1]`, `den = a − 2b + c < 0`.
     `δ = clamp(0.5·(a − c)/den, −0.5, 0.5)`; harmonic estimate `(f[j] + δ·df)/k`.
     (Without the local-max/concavity/clamp guards the estimate exploded to 72 % error in some cases.)
   - Consistency: anchor on the most prominent qualified harmonic and drop estimates more than 0.4 % away from it
     (a noise bump near `k·g` with prom ≥ 10 dB otherwise drags the mean — found by P9: −0.5 % at 980 rpm).
   - Result = prominence-weighted mean of the consistent harmonic estimates, `confidence: 'high'`. If no harmonic qualified,
     return the coarse value with `confidence: 'low'` — be honest instead of guessing.
   - Validated: 'high' estimates within 0.15 % in 300 phone-like cases (1× attenuated 25 dB, 100 Hz hum present,
     machines at 980–2970 rpm, nominal off by up to ±10 %); pure harmonic series within 0.04 %. Typical 'low' case: a 2-pole motor at ~2970 rpm whose 2×
     (≈ 99 Hz) sits inside the masked 100 Hz hum — physically inseparable with 1-second segments.
   - **'low' contract (spec decision):** 'low' means "I could not measure the speed, so I fall back to the nameplate",
     so it must never be worse than the nameplate: `|error| ≤ max(3 %, nominal error + 0.5 %)`, where nominal error =
     |nominalHz − trueHz| / trueHz. Reason: a 2-pole motor at ~2970 rpm with its 2× inside the masked 100 Hz hum
     carries no speed information, so the nameplate fallback is the honest answer.
8. **Bearing kinematics** (n balls, ball diameter d, pitch diameter D, contact angle φ, shaft frequency fr),
   `c = (d/D)·cos φ`:
   - BPFO = n/2 · fr · (1 − c)  BPFI = n/2 · fr · (1 + c)
   - BSF = D/(2d) · fr · (1 − c²)  FTF = fr/2 · (1 − c)
   - Preset "6205 (CWRU test-rig geometry)": n = 9, d = 7.94 mm, D = 39.04 mm, φ = 0.
     At 1450 rpm → BPFO ≈ 86.63 Hz, BPFI ≈ 130.87 Hz, BSF ≈ 56.95 Hz, FTF ≈ 9.63 Hz.
9. **Adaptive threshold — CFAR with decoys** (makes false alarms rare; reproducible, no randomness):
   - `known` = { k·fr, k·BPFO, k·BPFI : k = 1..10 }.
   - Grid of 480 evenly spaced frequencies between `0.5·min(BPFO,BPFI)` and `1.6·max(BPFO,BPFI)`.
     Keep `g` only if `|g − kf| > 0.06·kf` AND `|2g − kf| > 0.06·kf` for every `kf` in `known` (typically 30–60 remain).
   - `threshold = max(6 dB, 99th percentile (linear interpolation) of searchScore(envelope, g) over kept g)`.
   - A bearing fault candidate (BPFO, BPFI) is reported when `searchScore > threshold`;
     `confidence = clamp((score − threshold) / 10, 0, 1)`. Report only the best bearing candidate.
10. **Shaft orders** on the raw Welch spectrum with the estimated speed `fr`: levels
    `L_k = 20·log10(max S within k·fr ± max(0.01·k·fr, 1.5·df))` and prominences `P_k = prom(k·fr)` for
    k = 0.5, 1, 1.5, 2, 2.5, 3 … 10. Rule sets live in the grimoire pages (frontmatter + text).
11. **Baseline comparison**: same machine, roughly the same phone position. A different phone position changes
    ALL levels together (gain), and the ambient noise can differ between days, so shaft rules must NOT use raw
    absolute levels or median-normalized deltas (both failed in the prototype). Use **ratios between tonal orders of
    the same recording**, compared with the same ratios in the baseline — invariant to gain AND ambient noise:
    - `d12 = (L_1 − L_2) − (L_1b − L_2b)`: how much 1× grew relative to 2× since the baseline.
    - "strong order" k: `P_k ≥ 8 dB` AND `L_k ≥ L_1 − 20 dB`.
    - Exact rules are in the grimoire pages. Defaults: ≥ +6 dB → *watch*, ≥ +10 dB → *alarm* (configurable).
    - Ranking: if mechanical looseness fires it ranks first; imbalance/misalignment are then listed as "also possible".
    - If every tonal order moved together by more than 6 dB, show a neutral note ("overall level changed —
      check phone placement") instead of a fault.
    Prototype (60 trials each, speed 600–3000 rpm, gain change ±6 dB, ambient SNR varying −5…10 dB between
    recordings): healthy 60/60 silent, imbalance 60/60, misalignment 60/60, looseness 60/60 (3 also flagged
    misalignment → handled by the ranking rule).
    Order levels are only comparable at the same shaft speed: shaft detectors compare with the baseline only if
    `speedHz` and `baseline.speedHz` agree within 3 %; otherwise they return null and the diagnosis notes "The speed
    differs from the healthy fingerprint, so I skipped the shaft comparison. Record at the same speed as the
    fingerprint." No detector reports a finding with confidence 0 (it returns null instead).
    Shaft faults need a baseline to raise the health state; without one they appear only as an informational
    "signature" card inviting the user to save a healthy fingerprint.
    Bearing faults are detected without a baseline (their envelope harmonics are abnormal in themselves).
12. **Health state**: no findings → *Silent*; any watch → *Whispering*; any alarm or a bearing finding with
    confidence ≥ 0.5 → *Wailing*.

Prototype results to preserve (synthetic signals, 10 s, nominal speed wrong by up to ±3 %): 60/60 bearing faults
classified correctly at SNR −10 dB, 0/150 false alarms on healthy machines; 100 % down to SNR −15 dB with exact speed.
With 6 s signals (used in tests): 40/40 correct at SNR −10 dB with ±3 % speed error, 0/60 false alarms.

## Ghost simulator (`src/ghosts/`) — deterministic, seeded
- PRNG: mulberry32(seed); Gaussian via Box–Muller. Same seed → identical signal.
- Healthy background: `0.05·sin(2π fr t + φ1) + 0.03·sin(2π 2fr t + φ2) + 0.04·sin(2π·2·lineHz·t)`.
- Imbalance raises the 1× amplitude from 0.05 to `0.05 + A` (same phase — adding with a random phase can cancel,
  which is exactly how field balancing works); misalignment raises 2× from 0.03 to `0.03 + A`; looseness raises
  1× and 2× by U(0.02, 0.08) each, adds orders k = 3..10 with amplitude U(0.02, 0.08) and `0.04·sin(2π·0.5·fr·t)`.
- Placement / environment options for tests: overall gain change (dB) and independent noise SNR per recording.
- Bearing defect: impacts at the fault frequency, interval `(1/f_fault)·(1 + N(0, 0.01))` (1 % slip jitter); each impact
  excites a resonance `f_res ∈ [2500, 7000] Hz`, damping ζ = 0.05, ring length 10 ms:
  `ring(t) = exp(−ζ·2π·f_res·t)·sin(2π·f_res·t)`. Inner race: impact amplitude `0.6 + 0.4·cos(2π fr t_i)`.
- Noise: Gaussian with power `P_ref / 10^(SNR/10)`, `P_ref` = power of the fault impacts (0.0105 if no bearing fault).

## Interfaces (src/types.ts)
```ts
type LineHz = 50 | 60;
interface Bearing { n: number; dMm: number; DMm: number; phiDeg: number; label?: string }
interface MachineProfile { id: string; name: string; type: 'motor'|'pump'|'fan'|'gearbox'|'other';
  rpmNominal: number; lineHz: LineHz; bearing?: Bearing; blades?: number; teeth?: number }
interface Spectrum { f: Float64Array; S: Float64Array; df: number }
interface OrderFeature { k: number; levelDb: number; promDb: number }   // k = 0.5, 1, 1.5, 2, 2.5, 3 … 10
interface Features { speedHz: number; orders: OrderFeature[];
  bearing?: { threshold: number; scores: Record<'BPFO'|'BPFI', { score: number; fStar: number }> };
  recordedAt: string }                                                     // small: this is what a baseline stores
interface Analysis { fs: number; raw: Spectrum; env: Spectrum & { band: [number, number]; kurtosis: number };
  speedHz: number; speedConfidence: 'high'|'low'; quality: { durationS: number; clipped: boolean; rmsDbfs: number };
  features: Features }
interface Evidence { label: string; freqHz: number; promDb: number; deltaDb?: number }
interface Finding { faultId: string; name: string; family: 'shaft'|'bearing'|'electrical'|'flow'|'gear';
  score: number; threshold: number; confidence: number; severity?: 'watch'|'alarm';
  evidence: Evidence[]; explanation: string; action: string }
interface Detector { id: string; family: Finding['family'];
  detect(a: Analysis, m: MachineProfile, baseline?: Features): Finding | null }
```
Detectors live in `src/detectors/<grimoire-id>.ts` and are registered in `src/detectors/registry.ts`.

## Test configuration (keep the agent loop fast)
- Property tests read their run count from `process.env.PROPERTY_RUNS` (default 25) and always use `seed: 42`.
- `vitest.config.ts` sets `test.env.PROPERTY_RUNS = '5'` → `npm test` is the FAST suite used by hooks.
- `vitest.full.config.ts` sets it to `'25'` → `npm run test:full` is the thorough suite (run before each commit/push).
- npm scripts:
  - `test` (fast suite), `test:full`, `test:unit` (`vitest run tests/unit`)
  - `typecheck`: `tsc -b` (the Vite React-TS template uses project references; `tsc --noEmit` at the root checks
    nothing). Make sure `tests/` and `scripts/` are covered by a tsconfig too.
  - `guard:golden`: `node scripts/guard-golden.mjs` — runs `git diff --name-only -- tests/golden`; if any golden test
    changed since the last commit it prints "Golden properties are protected: revert tests/golden
    (git restore tests/golden) and fix the code instead" and exits with code 1.
  - `check`: `npm run guard:golden && npm run typecheck && npm test` (used by the Post Task Execution hook)
  - `samples`: `tsx scripts/make-samples.ts` (add `tsx` as a dev dependency)
- npm runs scripts with cmd.exe on Windows, so `&&` inside package.json scripts is fine, but hook commands and
  terminal commands must not use `&&` (Windows PowerShell 5.1 does not support it): call npm scripts instead.

## Project safety (read before any scaffolding)
- The repository already contains `.kiro/`, `grimoire/`, `powers/`, `LICENSE` and `README.md`. Never delete, move
  or overwrite them.
- NEVER run `npm create vite` (or any scaffolder) in the repository root: in a non-empty folder it offers
  "Remove existing files and continue" and `--overwrite` deletes everything except `.git`. Create the Vite files
  by hand (package.json, vite.config.ts, tsconfig files, index.html, src/main.tsx) or scaffold into a temporary
  folder outside the repo and copy only the needed files in.
- Commit before large changes so anything can be restored with `git restore`.

## Grimoire in the app
Load the pages at build time: `import.meta.glob('/grimoire/*.md', { query: '?raw', import: 'default', eager: true })`,
skip `_TEMPLATE.md`, parse the frontmatter, render the four sections.

## Demo samples (judges may test the app without any machine)
- `scripts/make-samples.ts` uses the ghost simulator to write 10-second 48 kHz mono 16-bit PCM WAV files to `public/samples/`:
  outer race (6205, 1450 rpm), inner race, a healthy/imbalanced pair, a healthy/misaligned pair.
- Real recordings made by the team (healthy + faulty machine) are also stored in `public/samples/` with a
  `samples.json` manifest (file, title, machine profile, which file is the baseline, real vs simulated).
- Home screen: "No machine nearby? Try a sample" — loads a sample (and its baseline) and runs the full diagnosis.

## Required properties (fast-check; heavy DSP properties use `{ numRuns: PROPERTY_RUNS, seed: 42 }`, 6-second signals)
1. FFT round trip: `ifft(fft(x)) ≈ x` (max abs error < 1e-9); Parseval holds within 1e-6 relative.
2. Pure tone at random f ∈ [20, 0.4·fs]: Welch peak within ±1 bin of f.
3. Bearing identities: `BPFO + BPFI = n·fr`, `FTF = BPFO / n` (relative error < 1e-12).
4. Speed: harmonic series k = 1..5 (fundamental attenuated up to 30 dB to mimic microphone roll-off) + noise →
   `estimateSpeed` returns `confidence: 'high'` and is within ±0.5 % of truth for any nominal within ±10 %.
5. Detection: for random fr ∈ [10, 50] Hz, f_res ∈ [2.5, 7] kHz, SNR ≥ −10 dB, nominal speed error ≤ 3 %:
   outer-race ghost → BPFO ranked first; inner-race ghost → BPFI ranked first.
6. False alarms: across 50 seeded healthy ghosts at SNR ∈ {5, −5, −15} dB, at most 1 bearing finding.
7. Every grimoire detector: its own ghost is detected and ranked first; healthy ghosts do not trigger it.
8. Placement robustness: a healthy ghost compared with a healthy baseline of the same machine, re-recorded with
   an overall gain change of up to ±6 dB and a different noise seed, never raises a shaft finding.
9. Mains-hum honesty: healthy ghosts at 980–2970 rpm on a 50 Hz grid with the 1× attenuated 25 dB (like a phone
   microphone) and the 100 Hz hum present, nominal off by up to ±10 % → every `'high'` estimate is within ±0.5 %
   and every `'low'` estimate satisfies `|error| ≤ max(3 %, nominal error + 0.5 %)` of the true speed (nominal error =
   |nominalHz − trueHz| / trueHz). Reason: 'low' means "fall back to the nameplate"; a 2-pole motor at ~2970 rpm with
   its 2× inside the masked 100 Hz hum carries no speed information, so the nameplate fallback is the honest answer.
Golden property tests live in `tests/golden/` and must never be weakened to make code pass — fix the code.

## Performance
Full analysis of a 10 s, 48 kHz recording should finish in < 3 s on a mid-range phone (worker thread).
