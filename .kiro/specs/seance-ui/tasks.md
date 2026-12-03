# Implementation Plan: Seance UI

## Overview

Language: TypeScript (strict), React 18 functional components, Vite. The plan builds the pure, testable modules first (WAV parser, spectrum thinning, storage, `diagnose()`), then the browser-facing modules (worker, loader, recorder), then shared components, then the screens, then wiring, and finally the Playwright end-to-end check.

Hard constraints for every task:
- Do NOT modify any file in `src/dsp/`, `src/ghosts/` or `tests/golden/`. Import their exported functions only.
- After each completed task, run `npm run check` (PowerShell, no `&&`), then commit with a clear message, staging the specific files by name (for example `git add src/audio/wav.ts` and then `git commit -m "Add WAV parser"`). Run the two git commands as separate calls.
- Property tests use `numRuns: Number(process.env.PROPERTY_RUNS ?? 25)` and `seed: 42`.
- Quality thresholds come from `src/dsp/quality.ts`; never duplicate them.
- Named exports only, except React pages (default export).
- Never use git commit --amend or any git command that opens an editor; always use git commit -m "...". Task-status updates in tasks.md go into the next normal commit.

## Tasks

- [x] 1. Set up the app shell, tooling and scripts
  - Check which of `vite.config.ts`, `tsconfig*.json` (covering `src`, `tests`, `scripts`) and `src/main.tsx` already exist; create only what is missing, by hand. Never run a scaffolder in the repo root.
  - Add devDependencies: `jsdom`, `@testing-library/react`, `@playwright/test`. Configure the `jsdom` environment per test file (`// @vitest-environment jsdom`) so the fast suite stays unchanged.
  - Add npm scripts without changing existing ones: `"preview": "vite preview --host 127.0.0.1 --port 4173"` and `"e2e": "playwright test --config playwright.config.ts"`. Keep `build` as `vite build`.
  - Make sure `index.html` has the title "BANSHEE — hear the wail before the machine dies" and a favicon link to `public/favicon.svg` (a small original spirit SVG).
  - Create `src/styles/tokens.css` with the Palette custom properties (night `#0b1016`, panels `#18232f`, bone `#ece6d8`, mint `#6fe3c8`, amber `#e8b85c`, red `#ff5a5f`).
  - Run `npm run typecheck` and `npm test` to confirm the golden suite still passes.
  - _Requirements: 17.1, 17.11, 17.12, 19.3, 19.4, 19.5, 19.6_

- [x] 2. Implement the WAV parser
  - [x] 2.1 Create `src/audio/wav.ts`
    - Export `parseWav(bytes: ArrayBuffer): { samples: Float32Array; fs: number } | { error: string }` and `encodeWav(samples: Float32Array, fs: number): ArrayBuffer`.
    - Walk the RIFF chunk list, skip unknown chunks, honor pad bytes of odd-sized chunks, average channels to mono, clamp a `data` chunk that declares more bytes than present, and return `{ error }` (never throw) for non-RIFF/WAVE input, non-16-bit-PCM format or a missing `data` chunk.
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 2.2 Write unit tests and the round-trip property test for the WAV parser
    - `tests/unit/wav.test.ts`: mono 16-bit PCM, stereo mixdown, `LIST` chunk before `data`, odd-sized chunk with pad byte, truncated `data` chunk, non-RIFF input, non-16-bit input.
    - `tests/properties/wav-roundtrip.property.test.ts`: **Property 1: WAV round trip** (same `fs`, samples within 1/32768).
    - **Validates: Requirements 7.6**
    - _Requirements: 20.1, 20.2_

- [x] 3. Implement spectrum thinning
  - [x] 3.1 Create `src/workers/thin.ts`
    - Export `thinSpectrum(s: Spectrum): Spectrum` (pure, no worker APIs) and the `ThinnedAnalysis` type from the design.
    - Keep every bin up to 1 kHz; above 1 kHz keep the maximum and its frequency for each contiguous group; size the groups so the output never exceeds 8 192 points.
    - _Requirements: 8.3, 8.4, 8.5_

  - [x] 3.2 Write unit tests and the property test for thinning
    - `tests/unit/thin.test.ts`: the 1 kHz boundary (max just below and just above it), maximum array length with a 48 kHz spectrum of ~31 500 bins.
    - `tests/properties/thin-spectrum.property.test.ts`: **Property 2: Spectrum thinning preserves the maximum** (and length ≤ 8 192).
    - **Validates: Requirements 8.4, 8.5, 8.6**
    - _Requirements: 20.4_

- [x] 4. Implement persistence
  - [x] 4.1 Create `src/storage/storage.ts`, `src/storage/machines.ts` and `src/storage/settings.ts`
    - `storage.ts`: `getJSON(key, default)`, `setJSON(key, value): boolean`, `remove(key): boolean`; every localStorage access in try/catch, corrupt JSON returns the default.
    - `machines.ts`: `StoredMachine` CRUD on key `banshee:machines` (profile plus optional `Features` baseline only; no audio, no full spectra); deleting a machine removes its baseline.
    - `settings.ts`: engineer-mode get/set on key `banshee:engineerMode`.
    - _Requirements: 2.8, 2.11, 3.1, 3.2, 3.4, 3.5, 12.7_

  - [x] 4.2 Write property and unit tests for storage
    - `tests/properties/machine-storage-roundtrip.property.test.ts`: **Property 6: Machine profile storage round trip** (custom bearing and no bearing).
    - `tests/properties/storage-never-throws.property.test.ts`: **Property 7: Storage never throws** with a throwing localStorage mock.
    - `tests/unit/storage.test.ts`: throwing localStorage, corrupt JSON, MachineProfile round trip, baseline delete.
    - **Validates: Requirements 2.9, 3.1, 3.2, 3.4**
    - _Requirements: 20.5_

- [x] 5. Implement `diagnose()`
  - [x] 5.1 Create `src/detectors/diagnose.ts`
    - Export `Diagnosis` and `diagnose(a, m, baseline, { isSample })`; run every registry detector, order with the existing `rankFindings`, derive the health state (alarm → Wailing; bearing with confidence ≥ 0.5 → Wailing; any finding → Whispering; else Silent).
    - Add the notes: missing fingerprint (own machine only), low speed confidence, 2× on mains hum (`nearHumLine` from `src/dsp/shaft-rules.ts`), and overall level change greater than 6 dB (reuse helpers from `shaft-rules.ts`, no new threshold constants).
    - Pure: import only from `../types`, `./registry`, `./rank` and `../dsp/shaft-rules`; no DOM, React or Worker API.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.14_

  - [x] 5.2 Write property test for determinism
    - `tests/properties/diagnose-determinism.property.test.ts`: **Property 3: Diagnose determinism**. Use generators wide enough to include empty `orders` and a missing `bearing`.
    - **Validates: Requirements 9.12**

  - [x] 5.3 Write property test for monotonicity
    - `tests/properties/diagnose-monotonicity.property.test.ts`: **Property 4: Diagnose health-state monotonicity** (adding a finding never lowers Silent < Whispering < Wailing).
    - **Validates: Requirements 9.13**

  - [x] 5.4 Write unit tests for `diagnose()`
    - `tests/unit/diagnose.test.ts`: Silent/Whispering/Wailing mapping, the bearing-confidence rule overriding `severity`, each note of Requirement 9, and a check that the file imports no DOM, React or Worker API.
    - _Requirements: 20.3, 9.14_

- [x] 6. Checkpoint - Ensure all tests pass
  - Run `npm run check`. Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement analysis worker and audio loading
  - [x] 7.1 Create `src/workers/analyze.worker.ts` and `src/workers/client.ts`
    - Worker: receive `{ id, x, fs, profile }`, call `analyze()`, thin `raw` and `env`, post `{ id, analysis }` or `{ id, error }`. Send `features` in full.
    - `AnalysisClient`: create the worker with `new Worker(new URL('./analyze.worker.ts', import.meta.url), { type: 'module' })`, transfer the sample buffer, resolve by request id, `discard(id)` ignores a late result, `dispose()` terminates.
    - Add a helper that, for a Sample with a `baseline` field, analyzes the baseline file first and returns its `Features` for the diagnosis.
    - _Requirements: 8.1, 8.2, 8.3, 8.5, 8.7, 8.8, 8.9, 18.1_

  - [x] 7.2 Create `src/audio/loader.ts`
    - Export `SampleManifestEntry`, `loadAudioFile(file)` (WAV parser first, then `decodeAudioData` with mono mix and the AudioContext closed after use) and `loadSample(entry)` (fetch from `samples/`, relative URL).
    - Use the sample rate reported by the parser or the decoder as `fs`.
    - _Requirements: 6.6, 7.7, 7.8, 18.2_

- [x] 8. Implement microphone capture
  - [x] 8.1 Create `src/audio/recorder.ts` and `public/recorder-worklet.js`
    - `startRecording(onProgress)` follows the design sequence: create and resume the AudioContext synchronously in the tap handler, `getUserMedia` with all processing off and `channelCount: 1`, `addModule('recorder-worklet.js')` from the plain public URL, worklet → gain 0 → destination, auto-stop at 10 s, manual stop returns samples so far, `fs = ctx.sampleRate`.
    - `cleanup()` is idempotent, guards each disconnect, and skips `close()` when the state is already `closed`.
    - `public/recorder-worklet.js` is plain JS that posts each 128-sample chunk.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_

  - [x] 8.2 Write the recorder cleanup unit test
    - `tests/unit/recorder.test.ts`: mocked `AudioContext` and `MediaStream`; calling `cleanup()` twice does not throw; `close` is skipped when the state is `closed`; `getUserMedia` constraints are as required.
    - _Requirements: 20.7, 4.2, 4.10_

- [x] 9. Build shared components
  - [x] 9.1 Create the theme and basic components
    - `src/styles/theme.css` (serif stack Palatino/Georgia for headings and Spirit lines, system sans body, pill buttons with min-height 48 px, glow panels, 390 px layout without horizontal scroll, `prefers-reduced-motion` disables float/pulse/wail animations).
    - `src/components/`: `Spirit.tsx` (original SVG with two eyes and flowing tail, float when idle, red fast pulse when wailing), `SpiritLine.tsx`, `StepStrip.tsx` ("1 · choose", "2 · listen", "3 · verdict"), `HealthBadge.tsx` (text, icon, color), `PrimaryButton.tsx`, `QualityMessage.tsx` (three mischievous messages, "Try again" button), `Menu.tsx` (Grimoire, Ghost Lab, Engineer mode toggle, home).
    - In Engineer mode the Spirit and narrative lines are replaced by plain technical labels.
    - _Requirements: 12.6, 13.1, 13.2, 13.3, 13.4, 13.5, 16.1, 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10, 17.14_

  - [x] 9.2 Create `src/components/EvidenceChart.tsx`
    - Pure SVG, no chart library. Export the coordinate mapping as a pure function. 70 dB window below the highest plotted value, log-frequency x axis, non-finite or zero values clamped to the lower bound, labelled markers (text plus color), severity accent for evidence peaks, and a visually hidden text list of marker labels and frequencies.
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.6, 11.7_

  - [x] 9.3 Write property test for chart bounds
    - `tests/properties/evidence-chart-bounds.property.test.ts`: **Property 5: Evidence chart points stay in bounds** (include zero, NaN and infinite values).
    - **Validates: Requirements 11.5, 11.7**

  - [x] 9.4 Create `src/components/Spectrogram.tsx`
    - Canvas, fed by an `AnalyserNode` (`fftSize` 4096, `smoothingTimeConstant` 0), log-frequency axis 20 Hz – 20 kHz, scrolling so mist rises upward, brightness normalized to a slowly decaying recent maximum, Palette colors, no image assets. Export the brightness mapping as a pure function returning a value in [0, 1].
    - Under reduced motion, draw frames without decorative animation.
    - Expose the `AnalyserNode` from `startRecording` (extend `src/audio/recorder.ts` only if needed, keeping its tests passing).
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 9.5 Write property test for brightness mapping
    - `tests/properties/spectrogram-brightness.property.test.ts`: **Property 8: Spectrogram brightness mapping is bounded**.
    - **Validates: Requirements 5.7**

  - [x] 9.6 Create `src/components/FindingCard.tsx`
    - Fault name, explanation, confidence bar with numeric percentage, recommended action, "Read in the Grimoire" link to `#/grimoire/<faultId>`. In Engineer mode add score, threshold and every evidence frequency with its prominence in dB.
    - _Requirements: 10.8, 12.2_

- [x] 10. Implement the Grimoire screen
  - [x] 10.1 Create `src/grimoire/loadPages.ts` and `src/pages/GrimoirePage.tsx`
    - Load with `import.meta.glob('/grimoire/*.md', { query: '?raw', import: 'default', eager: true })`, skip `_TEMPLATE.md`, parse frontmatter in try/catch (malformed frontmatter shows the body only), render the four sections as React text nodes (no `dangerouslySetInnerHTML`).
    - List pages by title; open the page whose id matches the route parameter. Default export for the page.
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7_

  - [x] 10.2 Write the markup-safety property and unit tests
    - `tests/properties/grimoire-literal-text.property.test.ts`: **Property 9: Grimoire renders markup as literal text**.
    - `tests/unit/grimoire.test.tsx`: a body containing `<script>alert(1)</script>` creates no script element (jsdom, `@testing-library/react`); malformed frontmatter does not crash.
    - **Validates: Requirements 14.4, 14.8**
    - _Requirements: 20.6_

- [x] 11. Implement the Ghost Lab
  - [x] 11.1 Create `src/ghostlab/mapping.ts` and `src/pages/GhostLabPage.tsx`
    - Before writing the mapping, read the option types in `src/ghosts/*.ts` and pass only the options each recipe supports; do not edit `src/ghosts/`. Clamp rpm to 600–2900 and SNR to −10…10; map severity to recipe options inside this UI file only. Use a fixed per-fault seed so the same inputs give the same signal.
    - Page: choose fault (one per registry entry), rpm, SNR, severity; on tap create the AudioContext inside the handler, play the ghost, then run the diagnosis as a Sample-like machine labelled "Simulated" with no baseline note and no "Save as healthy fingerprint" button.
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.6, 15.7_

  - [x] 11.2 Write unit tests for the Ghost Lab mapping
    - `tests/unit/ghostlab-mapping.test.ts`: clamping at the bounds, determinism for equal inputs, only supported options present per fault.
    - _Requirements: 15.4, 15.5, 15.6_

- [x] 12. Build the main-flow screens and wire the app
  - [x] 12.1 Create `src/app/router.ts` and `src/app/AppState.tsx`
    - Hash router hook (`#/`, `#/machine/new`, `#/machine/:id`, `#/listen/:machineId`, `#/diagnosis`, `#/grimoire`, `#/grimoire/:id`, `#/ghost-lab`); unknown routes render the home screen with a "page not found" Spirit line; browser back works through hash history.
    - React context (no state library) holding the current machine, the last `Analysis`, the machine origin (own / sample / ghost), and engineer mode backed by `settings.ts`. `#/diagnosis` without a result redirects to `#/`.
    - _Requirements: 16.3, 16.4, 12.1, 12.7, 19.5_

  - [x] 12.2 Create `src/pages/SeancePage.tsx`
    - Spirit line, Step_Strip, exactly one primary button "Listen to a machine" (opens the machine card), saved machines list, privacy text, and the "No machine nearby? Try a sample" section from `samples.json` (omit baseline entries, tag "Real recording" or "Simulated", show titles exactly as written). Selecting a sample loads it, runs the full analysis (baseline first when present) and opens the Diagnosis screen. If `samples.json` fails to load, hide the list and show a message.
    - Show a banner when saving is unavailable.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 3.3, 18.5, 21.5_

  - [x] 12.3 Create `src/pages/MachineCardPage.tsx`
    - Inputs for name, type, nameplate rpm, grid frequency; bearing selector with "I don't know", "6205 (CWRU test-rig geometry)", "6203", "6204", "6206", "6305", "Custom" (custom shows n, d, D, contact angle). Put the validation and preset table in a small pure helper in the same folder so it can be unit tested. Inline messages disable save. Save, edit and confirmed delete (also removes the baseline); after save open the Listen screen.
    - Use the 6205 preset values from tech.md (n = 9, d = 7.94 mm, D = 39.04 mm, φ = 0); look up standard geometries for the other presets and mark them as typical values.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.10, 2.11_

  - [x] 12.4 Create `src/pages/ListenPage.tsx`
    - Spirit line "Hold me against the machine. I'm listening…", placement tips, Spectrogram, progress bar with elapsed-seconds text, one primary record/stop button, secondary file upload. `startRecording` is called directly in the click handler; cleanup runs on unmount. On finish show "Shh… let me think." and call the `AnalysisClient`. Microphone denied or `getUserMedia` missing shows the "I can't hear without ears…" message with upload and sample buttons; undecodable file shows the error message with "Try again". Worker errors show "analysis failed" with "Try again".
    - _Requirements: 4.11, 4.12, 4.13, 5.1, 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.8_

  - [x] 12.5 Create `src/pages/DiagnosisPage.tsx`
    - Title "The Banshee speaks"; quality problems (order: too short, clipped, too quiet, using `Analysis.quality` and `src/dsp/quality.ts` constants) replace the verdict with `QualityMessage` and "Try again" returning to the Listen screen. Otherwise show the health badge, Spirit line per state, measured speed in rpm with confidence (and nameplate note when low), Finding_Cards (primary list, then "Also possible" from `alsoPossible`), notes, the two Evidence_Charts (raw with 1×/2×/3× markers; envelope with BPFO/BPFI and evidence markers, replaced by a message when the machine has no bearing), the screening-tool disclaimer, the "Simulated" label, the visual wail animation (no sound unless enabled), "Save as healthy fingerprint" for own machines only, an Engineer-mode toggle, and exactly one primary button.
    - Engineer mode adds envelope band, kurtosis, CFAR threshold, quality numbers and the shaft-order table (L and P per k).
    - Discard the result if the screen is left during analysis.
    - _Requirements: 8.9, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.9, 10.10, 10.11, 10.12, 10.13, 10.14, 10.15, 10.16, 10.17, 10.18, 12.1, 12.2, 12.3, 12.4, 12.5, 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 18.3, 18.4_

  - [x] 12.6 Create `src/app/App.tsx` and wire `src/main.tsx`
    - Root component renders the routed page inside `AppState` provider with the Menu available on every screen. Main-flow screens link to Grimoire and Ghost Lab only through the Menu and the "Read in the Grimoire" link. Make no network request other than static assets and `public/samples`.
    - _Requirements: 1.10, 16.1, 16.2, 17.13, 18.2, 19.5_

  - [x] 12.7 Write component smoke tests and the machine-card validation tests
    - `tests/unit/components.test.tsx` (jsdom): `EvidenceChart`, `Spectrogram` (canvas stubbed), `FindingCard`, `StepStrip`, `HealthBadge` render with representative props; the Seance and Diagnosis pages each render exactly one primary button.
    - `tests/unit/machine-card.test.ts`: rpm range 60–20 000, empty name, custom bearing rules (n < 3, d or D ≤ 0, d ≥ D), "I don't know" yields no `bearing` field.
    - _Requirements: 1.3, 2.4, 2.5, 2.6, 2.7, 10.18_

- [x] 13. Checkpoint - Ensure all tests pass
  - Run `npm run guard:golden`, `npm run typecheck` and `npm run test:full`. Confirm `git diff --name-only -- src/dsp src/ghosts tests/golden` prints nothing. Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 19.1, 19.2, 19.3, 19.4_

- [x] 14. Fix findings from the manual browser test
  - [x] 14.1 Fix the bugs and polish the layout found at 390×844
    - Samples: in `scripts/make-samples.ts` peak-normalize every simulated signal to 0.5 before encoding, then run `npm run samples`. Do not change real recordings or any titles in `samples.json`.
    - Spirit lines: Silent → "Silent. I hear nothing wrong in this machine.", Whispering → "Shh… the machine is whispering. Keep an eye on it.", Wailing → "It's wailing. Here's why."
    - Diagnosis tag: use the sample's own `simulated` field (simulated → "Simulated", real → "Real recording" as a mint tag); ghosts → "Simulated"; own recordings get no tag.
    - Links: spirit mint `#6fe3c8`, underline on hover and focus (WCAG AA on the dark background).
    - Page container: max-width 720 px, margin 0 auto, padding 0 16 px; nothing touches the screen edge. Vertical rhythm of 16–24 px between the spirit, the step strip, the primary button and each section.
    - Sample list: no bullets (list-style none, padding 0); each sample is a left-aligned card with the tag as a small chip above the title.
    - Raw chart x range 0 → min(max(12·speedHz, 200), 1500) Hz. Envelope chart 0 → min(4·BPFI, 900) Hz with a bearing, otherwise 0 → min(max(8·speedHz, 150), 600) Hz.
    - Unit tests for the spirit lines, the tag choice and the chart ranges. Finish with `npm run check`, commit with `git commit -m`, then `git push`.
    - _Requirements: 10.2, 10.3, 10.4, 10.16, 11.2, 17.5, 17.12_
- [x] 15. End-to-end verification with Playwright (final task)
  - [x] 15.1 Create `playwright.config.ts` and `tests/e2e/seance.spec.ts`
    - Config: viewport 390×844, a `webServer` that runs `npm run preview` against the existing `dist/` output (`url` `http://127.0.0.1:4173`, `reuseExistingServer: true`), and `testDir: 'tests/e2e'`. Keep `tests/e2e` out of the Vitest include patterns so `npm test` does not pick it up.
    - Spec: attach a `console` listener before navigation and record every message of the whole run; fail if any has level `error`.
    - Click the sample titled exactly `Outer race defect, 6205 at 1450 rpm — SIMULATED` (read the title from `public/samples/samples.json` at test time so it cannot drift) and assert the health state *Wailing* and that the first Finding_Card is `bearing-outer-race`.
    - Return home, click `Imbalanced motor — SIMULATED` and assert a finding with `faultId` `imbalance` (use a stable `data-fault-id` attribute on Finding_Cards).
    - Open the Grimoire and Ghost Lab from the Menu and assert no console errors.
    - Install the Chromium browser once with `npx playwright install chromium` before the first run.
    - _Requirements: 21.1, 21.2, 21.3, 21.4, 21.5, 21.6_

  - [x] 15.2 Build and run the end-to-end check
    - Run `npm run build` (PowerShell, one command per call), then `npm run e2e`; the Playwright `webServer` starts `npm run preview` itself. Do not start a dev server. Fix any failure in the app code, never in `src/dsp`, `src/ghosts` or `tests/golden`.
    - Finish with `npm run check` and `npm run guard:golden`, then commit.
    - _Requirements: 19.2, 19.3, 19.4, 21.1, 21.2, 21.3, 21.4, 21.6_

- [ ] 16. Limit bearing presets to checked geometry
  - [-] 16.1 Keep only "I don't know", the 6205 (CWRU test-rig geometry) preset and "Custom geometry…"
    - In `src/pages/machineCardValidation.ts` remove the 6203, 6204, 6206 and 6305 presets and choices; rename the "Custom" label to "Custom geometry…". Saved machines with a removed preset geometry must still load (show them as custom geometry with their stored values).
    - Update the machine-card tests, run `npm run check`, commit with `git commit -m`, then `git push`.
    - _Requirements: 2.2, 2.3_
## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. The Correctness Properties 1–9 of the design map to tasks 2.2, 3.2, 5.2, 5.3, 9.3, 9.5, 4.2 (two properties) and 10.2.
- Each task ends with `npm run check` and a commit of the files it touched. Never use `&&` in terminal commands.
- Sample titles are read from `public/samples/samples.json` and must not be edited.
- This workflow only creates the plan. Start execution by opening this file and choosing "Start task" next to a task.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "3.2", "4.2", "5.2", "5.3", "5.4"] },
    { "id": 3, "tasks": ["6"] },
    { "id": 4, "tasks": ["7.1", "7.2", "8.1", "9.1"] },
    { "id": 5, "tasks": ["8.2", "9.2", "9.4", "9.6", "10.1", "11.1"] },
    { "id": 6, "tasks": ["9.3", "9.5", "10.2", "11.2", "12.1"] },
    { "id": 7, "tasks": ["12.2", "12.3", "12.4", "12.5"] },
    { "id": 8, "tasks": ["12.6"] },
    { "id": 9, "tasks": ["12.7"] },
    { "id": 10, "tasks": ["13"] },
    { "id": 11, "tasks": ["14.1"] },
    { "id": 12, "tasks": ["15.1"] },
    { "id": 13, "tasks": ["15.2"] },
    { "id": 14, "tasks": ["16.1"] }
  ]
}
```
