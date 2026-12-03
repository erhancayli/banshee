# Design Document: Seance UI

## Overview

Seance UI is the React application shell and screens for BANSHEE. It owns everything between the
browser APIs (microphone, file upload, localStorage) and the pure DSP/detector/ghost core that
already exists in `src/dsp`, `src/detectors` and `src/ghosts`. This feature does not change the
core: it consumes `analyze()`, the `registry`, `rankFindings()` and the ghost recipe functions
through their existing exported signatures.

The three-step main flow (choose → listen → verdict) is implemented as four routed screens
(`Seance`, `MachineCard`, `Listen`, `Diagnosis`) plus three screens one level down behind a `Menu`
(`Grimoire`, `GhostLab`, and an Engineer-mode toggle that is a setting, not a screen). A new pure
function, `src/detectors/diagnose.ts`, wraps the registry + `rankFindings` + health-state and note
rules into one testable entry point. A Web Worker (`src/workers/analyze.worker.ts`) hosts `analyze()`
so the UI thread never runs FFTs.

Everything that touches the DOM, Web Audio, or localStorage lives in `src/audio/`, `src/workers/`,
and a new `src/storage/` module, all outside `src/dsp` and `src/ghosts`.

## Architecture

```mermaid
graph TD
  subgraph Main Thread
    App[App.tsx + HashRouter]
    Seance[Seance screen]
    MachineCard[Machine card screen]
    Listen[Listen screen]
    Diagnosis[Diagnosis screen]
    Grimoire[Grimoire screen]
    GhostLab[Ghost Lab screen]
    Recorder[audio/recorder.ts]
    Loader[audio/loader.ts]
    WavParser[audio/wav.ts]
    Client[workers/client.ts: AnalysisClient]
    Storage[storage/*.ts]
    Diagnose[detectors/diagnose.ts]
  end
  subgraph Worker Thread
    Worker[workers/analyze.worker.ts]
    AnalyzeFn[dsp/analyze.ts: analyze()]
    Thin[workers/thin.ts: thinSpectrum()]
  end

  App --> Seance & MachineCard & Listen & Diagnosis & Grimoire & GhostLab
  Listen --> Recorder
  Listen --> Loader --> WavParser
  Recorder -->|samples, fs| Client
  Loader -->|samples, fs| Client
  Client <-->|postMessage| Worker
  Worker --> AnalyzeFn --> Thin
  Diagnosis --> Diagnose
  Diagnose --> Registry[detectors/registry.ts]
  Diagnose --> Rank[detectors/rank.ts: rankFindings]
  MachineCard --> Storage
  Diagnosis --> Storage
  GhostLab --> GhostRecipes[ghosts/*.ts via registry]
```

**Boundary rule:** `src/dsp/`, `src/ghosts/` and `tests/golden/` are read-only for this feature.
All new code calls their exported functions; none of their internals are duplicated or re-implemented
in the UI layer (e.g. quality thresholds live only in `src/dsp/quality.ts`, imported wherever needed).

### Routing

Hash-based routing (`#/`, `#/machine/new`, `#/machine/:id`, `#/listen/:machineId`,
`#/diagnosis`, `#/grimoire`, `#/grimoire/:id`, `#/ghost-lab`) implemented with a ~60-line custom
hook (`src/app/router.ts`) reading/writing `location.hash` and `window.addEventListener('hashchange', …)`,
plus `history.pushState`-free navigation (hash changes are themselves history entries, so the
browser back/forward buttons work without a router library, satisfying Req 19.5 "no global state
library" and keeping the bundle small). Hash routing is chosen over the History API because the
app is a static deploy on Vercel/Netlify: hash routes need no server rewrite rule, and a judge
opening a deep link from a refreshed tab never gets a 404.

- Unknown hash → render `Seance` with `spiritLine` set to a "page not found" line (Req 16.4).
- `Diagnosis` is not addressed by a stable id; it renders from in-memory state produced by the
  last analysis. If the user navigates to `#/diagnosis` directly (e.g. after a refresh) with no
  in-memory result, the router redirects to `#/` (treated the same as unknown route content-wise,
  but keeps the specific "not found" copy only for truly unknown hashes).
- The Analysis_Client result and the "current machine" live in a small `AppState` context
  (`useState` + React context — no Redux/Zustand, per Req 19.5), not in the URL, because an
  `Analysis` is ~100 KB of typed arrays and unsuitable for serialization into a hash.

## Components and Interfaces

### Directory layout (new files only)

```
src/
  app/
    router.ts            # useHashRoute() hook
    AppState.tsx          # React context: current machine, last Analysis, engineer mode
    App.tsx               # root component, default export
  audio/
    wav.ts                # parseWav(), encodeWav() (encodeWav only used by tests)
    loader.ts              # loadAudioFile(), loadSample()
    recorder.ts            # startRecording(), RecorderHandle
  workers/
    analyze.worker.ts      # worker entry: onmessage -> analyze() -> thinSpectrum() -> postMessage
    thin.ts                # thinSpectrum() — pure, unit-testable outside the worker
    client.ts              # AnalysisClient class, main-thread wrapper
  detectors/
    diagnose.ts            # diagnose() — the only new file inside src/detectors (does not touch existing files)
  storage/
    storage.ts              # getJSON()/setJSON()/remove() try/catch wrapper
    machines.ts              # MachineProfile CRUD + baseline CRUD built on storage.ts
    settings.ts              # engineerMode get/set
  ghostlab/
    mapping.ts              # rpm/severity -> ghost options (Req 15.6), UI-only
  components/
    Spirit.tsx, SpiritLine.tsx, StepStrip.tsx, HealthBadge.tsx, FindingCard.tsx,
    EvidenceChart.tsx, Spectrogram.tsx, QualityMessage.tsx, Menu.tsx, PrimaryButton.tsx
  pages/
    SeancePage.tsx, MachineCardPage.tsx, ListenPage.tsx, DiagnosisPage.tsx,
    GrimoirePage.tsx, GhostLabPage.tsx
  grimoire/
    loadPages.ts            # import.meta.glob + frontmatter parser
  styles/
    theme.css, tokens.css
public/
  recorder-worklet.js       # plain file, NOT bundled (Req 4.4)
```

### `src/detectors/diagnose.ts`

```ts
export interface DiagnosisNote { text: string }
export interface Diagnosis {
  findings: Finding[];           // output of rankFindings, in display order
  health: 'Silent' | 'Whispering' | 'Wailing';
  notes: DiagnosisNote[];
}

export function diagnose(
  a: Analysis,
  m: MachineProfile,
  baseline: Features | undefined,
  opts: { isSample: boolean },
): Diagnosis
```

- Calls `registry.map(r => r.detector.detect(a, m, baseline)).filter(f => f !== null)`, then
  `rankFindings(findings)`.
- `health` derivation (Req 9.3–9.6), evaluated in this order against the **unranked** finding list
  (order never affects the health state, only display order does):
  1. `findings.some(f => f.severity === 'alarm')` → `Wailing`.
  2. `findings.some(f => f.family === 'bearing' && f.confidence >= 0.5)` → `Wailing`.
  3. `findings.length > 0` → `Whispering`.
  4. else → `Silent`.
- Notes, each independently appended when its condition holds (Req 9.7–9.11):
  - No baseline + `!opts.isSample` → missing-fingerprint note.
  - `a.speedConfidence === 'low'` → low-confidence note.
  - `nearHumLine(2 * a.speedHz, m.lineHz)` (imported from `src/dsp/shaft-rules.ts`, already exported)
    → hum note.
  - Baseline present, `findings.length === 0`, and every strong order's level moved by more than
    6 dB vs baseline (reusing `getOrder`/`isStrong` from `shaft-rules.ts` — no new threshold
    constants, satisfying Req 13.7's spirit of not duplicating DSP constants) → "check phone
    placement" note.
- Pure: imports only from `../types`, `./registry`, `./rank`, `../dsp/shaft-rules`. No DOM, no
  React, no Worker API (Req 9.14) — enforced by an ESLint-free convention plus a unit test that
  statically grep-checks the file's import list (cheap, no DOM-in-node issue).

### "Also possible" flag (Req 10.9)

`rankFindings` (unchanged, in `src/detectors/rank.ts`) already sets `alsoPossible: true` on
imbalance/misalignment findings when looseness also fires, and returns them in display order
(looseness, then unrelated findings, then the `alsoPossible` ones last). The Diagnosis screen does
not recompute this: it reads `finding.alsoPossible` directly and renders two lists — all findings
with `alsoPossible !== true` under the primary heading, then the rest under "Also possible",
preserving the order `diagnose()` already returned. No new ranking logic is written in the UI.

### Analysis worker and spectrum thinning (Req 8)

`src/workers/client.ts`:

```ts
export class AnalysisClient {
  constructor();
  analyze(x: Float32Array, fs: number, profile: MachineProfile): Promise<Analysis>; // thinned
  terminateStale(): void; // called on navigation away; see below
  dispose(): void;
}
```

- Creates the worker once with
  `new Worker(new URL('../workers/analyze.worker.ts', import.meta.url), { type: 'module' })`
  (Req 8.1), reused across calls.
- Each `analyze()` call sends `{ id, x, fs, profile }` via `postMessage` with `x.buffer` transferred
  (zero-copy transfer of the Float32Array, since the caller no longer needs the raw buffer after
  handoff). The worker replies `{ id, analysis }` or `{ id, error }`.
- Request IDs let `Promise`s resolve out of order and let `DiagnosisPage`'s cleanup effect ignore
  (not just leave pending) a reply for a request whose caller has since unmounted (Req 8.9): the
  client keeps a `Set<number>` of "discarded" ids; unmount calls `discard(id)`; the message handler
  checks the set before resolving.
- `analyze.worker.ts` body:
  ```ts
  import { analyze } from '../dsp/analyze';
  import { thinSpectrum } from './thin';
  self.onmessage = (e) => {
    const { id, x, fs, profile } = e.data;
    try {
      const a = analyze(x, fs, profile);
      const thinned = { ...a, raw: thinSpectrum(a.raw), env: { ...a.env, ...thinSpectrum(a.env) } };
      (self as any).postMessage({ id, analysis: thinned });
    } catch (err) {
      (self as any).postMessage({ id, error: String(err) });
    }
  };
  ```
  `analyze()` itself is untouched; thinning is a post-processing step applied only to the two
  `Spectrum`-shaped fields before the message leaves the worker. `features.orders` and
  `features.bearing` (the small ~1 KB part that baselines store) are sent in full, never thinned.

**`thinSpectrum` (Req 8.3, 8.4, 8.6, Property: max-preserving invariant):**

```ts
export function thinSpectrum(s: Spectrum): Spectrum {
  const keepIdx = s.f.findIndex((hz) => hz > 1000); // first bin above 1 kHz
  const headEnd = keepIdx === -1 ? s.f.length : keepIdx;
  const tailLen = s.f.length - headEnd;
  const groups = Math.max(1, Math.ceil(tailLen / Math.max(1, (MAX_POINTS - headEnd))));
  // MAX_POINTS = 8192; group size chosen so headEnd + ceil(tailLen/groupSize) <= MAX_POINTS
  ...
}
```

Design choice: keep every bin up to 1 kHz verbatim (Req 8.4's first clause), then partition the
remaining bins above 1 kHz into contiguous groups and keep `{ f: freq of the max bin in the group,
S: max value in the group }` per group, sized so total output length never exceeds 8192 (Req 8.5).
At `df ≈ 0.73 Hz` and `fs = 48 000`, there are ~1370 bins below 1 kHz and ~31,500 bins up to
Nyquist, so grouping is always necessary and the 8192 cap is always respected by construction
(group count is computed from the cap, not assumed). The maximum of the full spectrum is always
either in the untouched head (if the global max is below 1 kHz) or preserved as some group's max
(if above), so `max(thinned.S) === max(original.S)` always holds — this is Property 2 below.

### Ghost Lab mapping (Req 15.6)

`src/ghostlab/mapping.ts` is the one place that turns a UI-level `(faultId, rpm, snrDb, severity)`
tuple into the options object a registry ghost function accepts, without editing `src/ghosts`:

```ts
export type Severity = 'mild' | 'moderate' | 'severe';

const SEVERITY_FRACTION: Record<Severity, number> = { mild: 0, moderate: 0.5, severe: 1 };

export function buildGhostOptions(
  faultId: string, rpm: number, snrDb: number, severity: Severity,
): { speedRpm: number; snrDb: number; gainDb: number } & Record<string, number> {
  const clampedRpm = Math.min(2900, Math.max(600, rpm));
  const clampedSnr = Math.min(10, Math.max(-10, snrDb));
  const base = { speedRpm: clampedRpm, snrDb: clampedSnr, gainDb: 0 };
  const frac = SEVERITY_FRACTION[severity];
  switch (faultId) {
    case 'imbalance':
      return { ...base, amplitude: 0.1 + frac * 0.3 };       // ImbalanceGhostOptions.amplitude range [0.1, 0.4]
    case 'misalignment':
      return { ...base, amplitude: 0.08 + frac * 0.22 };     // MisalignmentGhostOptions.amplitude range [0.08, 0.3]
    case 'bearing-outer-race':
    case 'bearing-inner-race':
      return base; // these recipes have no severity knob besides snrDb; severity maps to snrDb only
    case 'mechanical-looseness':
      return base; // LoosenessGhostOptions has no amplitude knob; severity is baked into the recipe
    default:
      return base;
  }
}
```

Every registry entry's `ghost` field has signature `(seed, options: { gainDb?; snrDb? }) =>
Float32Array`, but the concrete option types (`ImbalanceGhostOptions`, `OuterRaceGhostOptions`, …)
accept more fields than the shared type declares; TypeScript structural typing lets
`buildGhostOptions`'s wider object satisfy whichever concrete function `registry[i].ghost` actually
is, so `GhostLabPage` can call `entry.ghost(seed, buildGhostOptions(entry.detector.id, rpm, snr,
severity))` uniformly for every entry without a cast. This mapping is read by `GhostLabPage` only;
it never imports into `src/ghosts` or `src/detectors/registry.ts`, so `src/ghosts` stays untouched
(Req 19.1) while still satisfying "pass only the options the recipe supports" (Req 15.6) because
each case only includes fields that fault's recipe interface declares — `amplitude` is omitted
entirely for bearing/looseness rather than passed and ignored.

A fixed per-fault seed (e.g. `hashString(faultId)`) is used for Ghost Lab synthesis so the same
`(faultId, rpm, snrDb, severity)` always reproduces the same signal (Req 15.5); the user does not
pick a seed.

### Recorder and iOS Safari flow (Req 4)

`src/audio/recorder.ts`:

```ts
export interface RecorderHandle {
  stop(): Float32Array;         // called by the user or automatically at 10s; returns samples so far
  cleanup(): void;              // idempotent; stops tracks, disconnects nodes, closes ctx if not already closed
  fs: number;
}
export function startRecording(
  onChunk?: (elapsedS: number) => void,
): Promise<RecorderHandle>
```

Call sequence, written to satisfy Req 4.1 ("create and resume the AudioContext synchronously
inside the tap handler before awaiting anything else") — this matters specifically for iOS
Safari, which only unlocks `AudioContext` state transitions inside the synchronous portion of a
user gesture handler:

1. **Synchronous, inside the onClick handler:** `const ctx = new AudioContext(); const resumeP =
   ctx.resume();` — both calls happen before any `await`, so iOS Safari associates the context
   with the gesture.
2. `await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression:
   false, autoGainControl: false, channelCount: 1 } })`.
3. `await ctx.audioWorklet.addModule('/recorder-worklet.js')` — loaded from the plain public URL,
   not a bundler import, because AudioWorklet's `addModule` requires a URL the browser fetches
   directly; Vite would otherwise hash/inline the file and break that fetch in production (Req
   4.4). `public/recorder-worklet.js` is copied byte-for-byte to the build output root by Vite's
   default static-asset handling (no plugin needed).
4. `await resumeP` (join the resume started in step 1).
5. Build graph: `MediaStreamSource -> AudioWorkletNode('recorder-worklet') -> GainNode(gain=0) ->
   ctx.destination`. The zero-gain sink (Req 4.5) is required because Safari and some Android
   WebViews stop delivering `process()` callbacks to a worklet with no path to `destination`,
   even though the worklet's own output is silence either way.
6. The worklet posts each 128-sample chunk (`port.postMessage`) to the node, whose `port.onmessage`
   appends it to a growing buffer on the main thread and calls `onChunk(elapsedS)` for the progress
   bar.
7. At `elapsedS >= 10` the handle auto-calls the same stop path used by the manual stop button
   (Req 4.7/4.8): both deliver `{ samples: concatenated Float32Array, fs: ctx.sampleRate }`.
8. `cleanup()`: `mediaStream.getTracks().forEach(t => t.stop())`, disconnect each node in a
   try/catch (disconnecting an already-disconnected node throws in some browsers, so each
   disconnect is individually guarded), then `if (ctx.state !== 'closed') await ctx.close()` (Req
   4.10). Guarded with a `let closed = false` flag so a second call is a no-op (Req 4.9) —
   satisfies the unit test of Req 20.7 with a mocked AudioContext.
9. `ListenPage`'s `useEffect` cleanup calls `handle.cleanup()` on unmount (covers Req 4.11, the
   user navigating away mid-recording).

`public/recorder-worklet.js` (plain JS, not TypeScript, since worklets load as raw scripts):

```js
class RecorderProcessor extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0)); // 128-sample Float32Array chunk
    return true;
  }
}
registerProcessor('recorder-worklet', RecorderProcessor);
```

### WAV parsing and audio loading (Req 7)

`src/audio/wav.ts` exports `parseWav(bytes: ArrayBuffer): { samples: Float32Array; fs: number } |
{ error: string }` and `encodeWav(samples: Float32Array, fs: number): ArrayBuffer` (used by the
round-trip test and reusable logic shared conceptually with `scripts/make-samples.ts`'s inline
encoder, though that script is untouched since it's outside this feature's file set).

`parseWav` walks RIFF chunks generically: read a 4-byte id and 4-byte little-endian size at each
offset, dispatch on id (`fmt `, `data`, anything else skipped), and advance `offset + 8 + size +
(size % 2)` (pad byte for odd sizes, Req 7.3). It records whether `fmt ` declared `audioFormat ===
1` (PCM) and `bitsPerSample === 16` before trusting a later `data` chunk; if `fmt ` never appeared,
if `data` never appeared, if the first 4 bytes aren't `RIFF` or bytes 8–11 aren't `WAVE`, or the
format isn't 16-bit PCM, it returns `{ error }` synchronously — no exception is thrown (Req 7.4).
If `data`'s declared size exceeds the bytes actually remaining in the buffer, parsing clamps to
`Math.min(declaredSize, bytes.byteLength - dataStart)` (Req 7.5). Multi-channel frames are
de-interleaved and averaged per Req 7.2.

`src/audio/loader.ts`:

```ts
export async function loadAudioFile(file: File): Promise<{ samples: Float32Array; fs: number } | { error: string }>
export async function loadSample(entry: SampleManifestEntry): Promise<{ samples: Float32Array; fs: number }>
```

`loadAudioFile` tries `parseWav(await file.arrayBuffer())` first; on `{ error }` it falls back to
`new AudioContext().decodeAudioData(...)`, mixes channels to mono by averaging, reads `fs` from the
decoded buffer's `sampleRate`, and that `AudioContext` is closed immediately after use (it exists
only for decoding, not output) — satisfying Req 7.7/7.8. If `decodeAudioData` also rejects, the
caller (`ListenPage`) shows the "file could not be read" message (Req 6.7).

### Diagnosis screen data: Evidence charts (Req 11)

`src/components/EvidenceChart.tsx` is a pure presentational SVG component:

```ts
interface Marker { label: string; freqHz: number; accent?: 'watch' | 'alarm' | 'neutral' }
interface EvidenceChartProps {
  spectrum: Spectrum;           // thinned, from Analysis
  freqRangeHz: [number, number];
  markers: Marker[];
  heightPx?: number; widthPx?: number;
}
```

Mapping: `dbAt(bin) = 20*log10(max(S[bin], EPS))`; `topDb = max(dbAt(bin) for bin in range)`;
`yFor(db) = clamp(db, topDb - 70, topDb)` linearly mapped to `[heightPx, 0]`. Any `S[bin]` that is
`0`, `NaN` or non-finite is replaced by `EPS = 1e-12` before the `log10` (so `dbAt` never produces
`-Infinity`/`NaN`), then clamped into the 70 dB window like every other point (Req 11.7). `xFor(hz)`
is a `log10` mapping across `freqRangeHz` so every marker and every spectrum point for `hz` inside
`freqRangeHz` lands inside `[0, widthPx]` by construction of the same clamp used for `y` — this is
the "points in bounds" invariant (Property 5 below). A `<text>` list mirroring `markers` (frequency
+ label) is rendered in a visually-hidden-but-accessible `<ul>` beneath the `<svg>` for Req 11.6.

## Data Models

New types, additive only (no edits to `src/types.ts`):

```ts
// src/storage/machines.ts
export interface StoredMachine {
  profile: MachineProfile;
  baseline?: Features;
}

// public/samples/samples.json entries (already exist; typed here for the loader)
export interface SampleManifestEntry {
  file: string;
  title: string;
  machineProfile: MachineProfile;
  isBaseline: boolean;
  baseline: string | null;
  simulated: boolean;
}

// src/detectors/diagnose.ts
export interface Diagnosis {
  findings: Finding[];
  health: 'Silent' | 'Whispering' | 'Wailing';
  notes: { text: string }[];
}

// src/workers/thin.ts — the wire shape leaving the worker
export type ThinnedAnalysis = Omit<Analysis, 'raw' | 'env'> & {
  raw: Spectrum;
  env: Spectrum & { band: [number, number]; kurtosis: number };
};
```

**localStorage keys** (all under one `storage.ts` wrapper, Req 3):

| Key | Value | Notes |
|---|---|---|
| `banshee:machines` | `StoredMachine[]` | includes `baseline` per machine (Features only, ~1 KB each) |
| `banshee:engineerMode` | `boolean` | Req 12.7 |

Storing all machines as one array (rather than one key per machine) keeps the wrapper's surface to
two key names and makes "list saved machines" (Req 1.4) a single read; the array is expected to
stay small (a technician's own machines, not a fleet database).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a
system — essentially, a formal statement about what the system should do. Properties serve as the
bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: WAV round trip

*For any* Float32Array signal with every sample in [−1, 1] and any sample rate in a realistic audio
range, encoding the signal as 16-bit PCM WAV and then parsing those bytes with `parseWav` SHALL
return the original sample rate and samples within 1/32768 of the originals.

**Validates: Requirements 7.6**

### Property 2: Spectrum thinning preserves the maximum

*For any* `Spectrum` (frequency/amplitude array pair of any length ≥ 1 with finite non-negative
amplitudes), the maximum value of `thinSpectrum(spectrum).S` SHALL equal the maximum value of
`spectrum.S`, and `thinSpectrum(spectrum).S.length` SHALL be at most 8192.

**Validates: Requirements 8.4, 8.5, 8.6**

### Property 3: Diagnose determinism

*For any* `Analysis`, `MachineProfile` and optional `Features` baseline, calling `diagnose()` twice
with the same arguments SHALL return deeply equal results (same findings in the same order, same
health state, same notes).

**Validates: Requirements 9.12**

### Property 4: Diagnose health-state monotonicity

*For any* list of findings produced by the registry detectors and any additional synthetic finding
appended to that list, the health state computed from the longer list SHALL NOT rank lower than the
health state computed from the shorter list, under the ordering Silent < Whispering < Wailing.

**Validates: Requirements 9.13**

### Property 5: Evidence chart points stay in bounds

*For any* `Spectrum` (including spectra containing zero, `NaN` or non-finite values) and any
frequency range and pixel dimensions, every marker and every plotted spectrum point computed by the
chart's coordinate mapping SHALL have `x` in `[0, widthPx]` and `y` in `[0, heightPx]`.

**Validates: Requirements 11.5, 11.7**

### Property 6: Machine profile storage round trip

*For any* valid `MachineProfile` (including one with a custom `Bearing` and one with no `bearing`
field), saving it through the `Storage` module and then loading it back SHALL return an object
deeply equal to the original.

**Validates: Requirements 2.9**

### Property 7: Storage never throws

*For any* sequence of get/set/remove calls made against a `Storage` wrapper whose underlying
`localStorage` is replaced by a mock that throws on every call, no call to the wrapper SHALL throw,
and every read SHALL return its documented default value.

**Validates: Requirements 3.1, 3.2, 3.4**

### Property 8: Spectrogram brightness mapping is bounded

*For any* finite magnitude value, any non-negative reference value, and any decay state, the
Spectrogram's brightness mapping function SHALL return a value in the closed range [0, 1].

**Validates: Requirements 5.7**

### Property 9: Grimoire renders markup as literal text

*For any* grimoire page body string, including strings containing `<script>`, `<img onerror=...>`
or other HTML/script-like markup, rendering that body through the Grimoire page's text renderer
SHALL produce DOM output whose text content equals the input string and SHALL create no `<script>`,
event-handler-bearing, or other markup-derived element.

**Validates: Requirements 14.4, 14.8**

### Reflection on redundant properties

Considered and rejected as redundant:
- A direct "WAV round trip preserves channel count" property is subsumed by Property 1 once the
  generator always produces mono input (the only shape `encodeWav` accepts); stereo-specific
  behavior (Req 7.2) is covered instead by a unit test with a concrete 2-channel fixture, since the
  averaging rule is a fixed transformation, not a round trip.
- A separate "thinning keeps every bin below 1 kHz" property was considered but it is an
  implementation detail of *how* Property 2's max-preservation and 8192-point cap are achieved,
  not an independently observable behavior; it is covered by a unit test with a concrete spectrum
  instead of its own property.
- "Diagnose never crashes on malformed input" was folded into Property 3/4 by using `fast-check`
  generators wide enough to include degenerate `Analysis` values (empty `orders`, missing
  `bearing`) rather than writing a fourth property.

## Error Handling

| Failure | Where caught | User-facing behavior |
|---|---|---|
| `getUserMedia` rejects or is unavailable | `recorder.ts` promise rejection, surfaced to `ListenPage` | "I can't hear without ears…" message + upload/sample buttons (Req 4.12, 4.13) |
| AudioWorklet module fails to load | same `startRecording` promise chain | same message as above (treated as a microphone failure, since recording cannot proceed) |
| `parseWav` returns `{ error }` and `decodeAudioData` also rejects | `loader.ts` → `ListenPage` | "file could not be read… WAV, M4A and MP3 are supported" + "Try again" (Req 6.7) |
| Worker throws inside `analyze()` | `analyze.worker.ts` catch → `{ id, error }` message | "analysis failed" + "Try again", app stays usable (Req 8.8) |
| `samples.json` fetch/parse fails | `SeancePage` load effect | sample list hidden, inline message, primary button still enabled (Req 1.11) |
| localStorage throws (private mode, quota) | `storage.ts` try/catch | reads return defaults; writes return `false`/report failure; a toast/banner states saving is unavailable, session stays usable (Req 3.2, 3.3) |
| Stored JSON is corrupt | `storage.ts` `JSON.parse` try/catch | treated as absent; default value returned (Req 3.4) |
| Quality gate fails (too quiet / clipped / too short) | `DiagnosisPage`, using `qualityGates()` output already present on `Analysis.quality` | verdict replaced by the matching mischievous message + "Try again"; priority order too short → clipped → too quiet (Req 13.1–13.5) |
| Grimoire page has malformed frontmatter | `grimoire/loadPages.ts` frontmatter parser try/catch | page renders with body only, no crash (Req 14.7) |
| Unknown route | `router.ts` | `Seance` screen with "page not found" spirit line (Req 16.4) |
| `rpm`/`SNR` out of range in Ghost Lab | `ghostlab/mapping.ts` clamp (same function as normal use, not a separate error path) | value silently clamped to nearest bound (Req 15.4) |

All of the above are recoverable: no failure path leaves the app in a state that requires a reload,
matching the "keep the current session usable" requirements threaded through Req 1.11, 3.3, 6.7,
8.8.

## Testing Strategy

**Unit tests** (`tests/unit/`), one file per module above, covering the concrete scenarios named in
Req 20:
- `wav.test.ts`: mono 16-bit PCM, stereo mixdown, unknown chunk (`LIST`) before `data`, odd-sized
  chunk with pad byte, truncated `data` chunk, non-RIFF input, non-16-bit input (Req 20.1).
- `diagnose.test.ts`: Silent/Whispering/Wailing mapping, the bearing-confidence-≥0.5 rule
  overriding `severity`, and one unit test per note in Req 9.7–9.11 (Req 20.3).
- `thin.test.ts`: a spectrum straddling the 1 kHz boundary with a known max placed just above and
  just below it, and an input large enough to exercise the 8192 cap (Req 20.4).
- `storage.test.ts`: a `localStorage` mock that throws on every call, a corrupt-JSON value, and a
  `MachineProfile` round trip (Req 20.5).
- `grimoire.test.ts`: a page body containing `<script>alert(1)</script>`, rendered with
  `@testing-library/react`, asserting `document.querySelectorAll('script').length === 0` (Req
  20.6).
- `recorder.test.ts`: a mocked `AudioContext`/`MediaStream` asserting `cleanup()` called twice does
  not throw (Req 20.7).
- Component smoke tests for `EvidenceChart`, `Spectrogram`, `FindingCard`, `StepStrip` render
  without crashing given representative props (supports Req 5, 10, 11 example-level checks that
  are not properties, e.g. "exactly one primary button per screen").

**Property tests** (`tests/properties/`), one file per property above, using `fast-check` (already
a dependency) with `numRuns: Number(process.env.PROPERTY_RUNS ?? 25)` and `seed: 42`, matching the
existing convention in `vitest.config.ts` / `vitest.full.config.ts`. Each test is tagged with a
comment `// Feature: seance-ui, Property N: <property text>` and implements exactly one property
with a single `fc.assert(fc.property(...))` call:

| File | Property |
|---|---|
| `tests/properties/wav-roundtrip.property.test.ts` | 1 |
| `tests/properties/thin-spectrum.property.test.ts` | 2 |
| `tests/properties/diagnose-determinism.property.test.ts` | 3 |
| `tests/properties/diagnose-monotonicity.property.test.ts` | 4 |
| `tests/properties/evidence-chart-bounds.property.test.ts` | 5 |
| `tests/properties/machine-storage-roundtrip.property.test.ts` | 6 |
| `tests/properties/storage-never-throws.property.test.ts` | 7 |
| `tests/properties/spectrogram-brightness.property.test.ts` | 8 |
| `tests/properties/grimoire-literal-text.property.test.ts` | 9 |

These live under `tests/properties/`, parallel to the existing detector property tests, and are
picked up by the existing fast suite (`npm test`, `PROPERTY_RUNS=5`) and full suite (`npm run
test:full`, `PROPERTY_RUNS=25`) without config changes, since both configs already set the env var
globally rather than per-directory. None of these tests touch `tests/golden/`.

**End-to-end check** (Req 21), added as a new script `scripts/e2e.ts` or a Playwright test file
under `tests/e2e/seance.spec.ts` (the Playwright MCP server configured in
`.kiro/settings/mcp.json` is used interactively during development; the committed, CI-runnable
version is a standalone `@playwright/test` spec, since the MCP server itself is a dev-time tool,
not a package dependency):

1. Run `npm run build` then `npm run preview` (the user runs these manually per the long-running
   command rule; the Playwright spec assumes a server is already up at the preview URL, consistent
   with Req 21.1's precondition).
2. Open the app at viewport 390×844.
3. Click the sample titled exactly `"Outer race defect, 6205 at 1450 rpm — SIMULATED"` (string
   taken verbatim from `public/samples/samples.json`, Req 21.5) → assert the Diagnosis screen shows
   health *Wailing* and the first `FindingCard`'s fault id is `bearing-outer-race` (Req 21.2).
4. Return home, click `"Imbalanced motor — SIMULATED"` → assert a finding with `faultId ===
   "imbalance"` is present (Req 21.3).
5. Open Grimoire and Ghost Lab from the menu; assert no console message at level `error` across the
   whole run (Req 21.4, 21.6), using Playwright's `page.on('console', …)` collected from navigation
   start.

This spec is new infrastructure (Req 20/21 ask for tests, not changes to `src/dsp`/`src/ghosts`), so
it does not violate the protected-files constraint. `package.json` gains one new script,
`"e2e": "playwright test tests/e2e"`, and `@playwright/test` is added as a new devDependency — both
additive changes, no existing script is modified.

**Why PBT applies here:** most of this feature's logic-bearing modules (WAV codec, spectrum
thinning, diagnose, chart coordinate mapping, storage wrapper, brightness mapping, markup escaping)
are pure functions with a wide input space and clear universal properties (round trips, invariants,
monotonicity), which is exactly where `fast-check` pays off per the project's existing convention.
Screens and navigation (Req 1, 6, 10, 12, 13, 16, 17) are UI composition and are covered by example-
based component/unit tests and the end-to-end check instead, not property tests, because their
correctness is about specific rendered content and flows rather than universal input-driven
behavior.
