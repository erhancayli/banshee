# BANSHEE: hear the wail before the machine dies

> In Irish folklore the banshee wails before a death. Machines wail too, long before they die.
> BANSHEE turns any phone into a machinery stethoscope. It listens to a running motor, pump or fan, finds the fault
> frequencies hidden in the sound, and tells you in plain language what is wrong and what to do.

**Live app:** https://banshee-wail.vercel.app · **Demo video:** https://www.youtube.com/watch?v=T4EbPYjT9QI · **Kiroween 2026 category:** Resurrection

Open the app on a phone and tap **"No machine nearby? Try a sample"**. You get a full diagnosis without a machine or
a microphone.

## Why
Unplanned downtime costs the world's 500 largest companies about $1.4 trillion a year (Siemens, *The True Cost of
Downtime 2024*). Bearings are the most common cause of electric-motor failure: 44 % in the IEEE survey and 41 % in the
EPRI study. Big plants watch their machines with vibration analyzers and specialists. Small workshops, farms, building
technicians and plants in developing countries have nothing, but every technician has a phone.

Railway **wheeltappers** once struck every wheel of a waiting train and listened for the dull note of a crack. Master
mechanics pressed a listening rod against bearing housings. BANSHEE resurrects that lost craft with modern signal
processing.

## What it does
1. **Choose** a machine (name, nameplate rpm, 50/60 Hz grid, bearing if known), or try a sample.
2. **Listen**: hold the phone on the running machine for 10 seconds while a live spectrogram rises like mist.
3. **The Banshee speaks**: *Silent* (healthy), *Whispering* (watch) or *Wailing* (alarm). Every finding has a
   plain-language explanation, the evidence (marked peaks on the spectrum and the envelope spectrum), a confidence and
   a concrete action.

It detects six faults today, each defined by one page in [`grimoire/`](grimoire/):

| Fault | Needs a healthy fingerprint? | How it is found |
|---|---|---|
| Bearing outer-race defect | no | envelope spectrum at BPFO, above an adaptive CFAR threshold |
| Bearing inner-race defect | no | envelope spectrum at BPFI, ±1× sidebands as evidence |
| Rotor or blade defect | no | once-per-revolution comb in the envelope spectrum (found on a real fan, see below) |
| Imbalance | yes | 1× grew relative to 2× since the healthy fingerprint |
| Misalignment | yes | 2× grew relative to 1× since the healthy fingerprint |
| Mechanical looseness | yes | new strong harmonics or half-orders since the healthy fingerprint |

Also:
- **Measured speed.** It estimates the real shaft speed from the sound and says when it is not sure.
- **Healthy fingerprint.** Save a recording of the healthy machine; later recordings are compared with it.
- **Engineer mode** replaces the theatre with the numbers: frequencies, prominences in dB, thresholds, envelope band,
  kurtosis, order table.
- **Ghost Lab** synthesizes faulty machines at any speed and noise level, for learning and testing.
- **Grimoire** in the app: every fault page, readable by technicians.
- **Private by design**: all analysis runs on the phone, in a Web Worker. The audio never leaves the device.

## How it works (for engineers)
- Raw capture: AudioWorklet, with echo cancellation, noise suppression and auto-gain switched off.
- Welch amplitude spectrum: Hann window, segments of about one second (next power of two), 50 % overlap.
- Envelope spectrum: Hilbert analytic signal, six candidate bands from one forward FFT, band chosen by kurtosis.
- Shaft speed: harmonic comb search with mains-hum masking and guarded parabolic refinement. "Low confidence" means
  "I fall back to the nameplate", never "worse than the nameplate".
- Bearing frequencies (BPFO, BPFI, BSF, FTF) from geometry; a CFAR threshold from 480 decoy frequencies keeps false
  alarms rare.
- Shaft rules compare ratios between orders of the same recording, so a different phone position or a noisier room
  cannot fake a fault, and they compare only recordings taken at the same speed.

BANSHEE is a screening tool, not a calibrated vibration analyzer. A phone microphone hears poorly below about 50 Hz,
where running speed lives, so the rules lean on harmonics, prominences and envelopes rather than absolute levels.
Confirm findings on critical machines with a vibration specialist.

## Field-tested on a real machine
The paper-flag demo is real: an iPhone SE on a laptop-cooler fan. Testing the live app on that fan exposed three
things the simulations had not, and each became a spec change plus a test within minutes:
1. Raw iPhone audio with auto-gain off is quiet (about −67 dBFS on the housing), so the "too quiet" gate moved from
   −60 to −85 dBFS, with a separate guard for a truly silent microphone.
2. A healthy fan has its own once-per-revolution pattern, so the rotor detector now ignores the pattern already present
   in the healthy fingerprint (±15 %).
3. The two fans run at slightly different speeds, so shaft detectors now skip the comparison when the measured speed
   differs from the fingerprint by more than 3 %.

Both real recordings are bundled as samples and locked into `tests/unit/real-fan-recordings.test.ts`.

## The Grimoire: teach BANSHEE a new fault in plain English
Every fault is one Markdown page: what it sounds like, why it happens, what to do, and a precise frequency rule. Kiro
turns each page into a detector, a seeded fault simulator ("ghost") and property-based tests. The rotor/blade page was
written this way during the hackathon, from an interview with the engineer, after the fault turned up on a real fan.

## Built with Kiro
Everything in this repository was built in Kiro. See [`.kiro/`](.kiro/) and the "How we used Kiro" section on Devpost.
- **Specs**: `dsp-core` (signal processing, fault simulator, golden properties) and `seance-ui` (the app). Each went
  requirements → design → tasks, and Kiro implemented every task.
- **Steering in three modes**: `product.md`, `tech.md` (the exact, prototype-validated algorithm) and `structure.md`
  are always included; `mechanical-faults.md` is included only when fault files are touched; `summon.md` is a manual
  `/summon` workflow.
- **Hooks**: `grimoire-summoner` turns a new grimoire page into a tested detector; `dsp-quick-check` runs unit tests
  when DSP, detector or ghost code is saved; `test-after-task` runs `npm run check` after every spec task.
- **Custom agents**: `fault-engineer` builds detectors and is denied write access to `tests/golden/`; `dsp-auditor`
  is read-only and audits the code against `tech.md`.
- **Kiro Power**: [`powers/banshee-grimoire`](powers/banshee-grimoire/) with two skills, `write-grimoire-page`
  (interview an engineer, write the page) and `summon-detector` (ghost, detector, property tests).
- **MCP**: Playwright drives the built app for the end-to-end check.

## Run it and test it
```bash
npm install
npm run dev          # http://localhost:5173 (the microphone needs HTTPS or localhost)
npm test             # fast suite (5 runs per property)
npm run test:full    # thorough suite (25 runs per property)
npm run check        # golden-test guard + type check + fast suite
npm run build && npm run e2e   # end-to-end check with Playwright (starts the preview server)
```
The golden properties in `tests/golden/` encode the physics: FFT round-trip, Welch peak position, bearing kinematic
identities, speed accuracy, mains-hum honesty, bearing detection, no false alarms on healthy machines, detector
coverage, placement robustness, simulator determinism. `npm run check` fails if anyone changes them.

## Samples
`public/samples/` holds two real iPhone recordings of the laptop-cooler fan (healthy, and with a paper flag on one
blade) and simulated ghosts (outer race, inner race, imbalance, misalignment, with a healthy baseline). Simulated
samples are always labeled "Simulated" in the app. `npm run samples` regenerates the simulated ones.

## Honest notes
- Built during Kiroween 2026, after October 30, 2026. All application code in this repository was generated in Kiro.
- I am a mechanical engineer, not a software developer. I used Claude (Anthropic) as an assistant for research,
  planning, drafting the steering and grimoire documents, reviewing Kiro's output, and editing the demo video. The
  algorithm was first prototyped in Python with that assistant and validated on synthetic signals before it went into
  `tech.md`.
- Bearing detection is validated on simulated signals with real bearing geometry. It has not yet been validated on a
  real damaged bearing recorded with a phone.

## Fault catalog

| id | name | domain | signature | properties |
|---|---|---|---|---|
| bearing-outer-race | Rolling bearing: outer race defect | envelope | BPFO = n/2 · fr · (1 − (d/D)·cos φ), searchScore above CFAR threshold | 7 |
| bearing-inner-race | Rolling bearing: inner race defect | envelope | BPFI = n/2 · fr · (1 + (d/D)·cos φ), searchScore above CFAR threshold, ±1× sidebands as evidence | 8 |
| imbalance | Imbalance (unbalance) | raw | 1× grows relative to 2× versus baseline: P_1 ≥ 10 dB and d12 ≥ 6 dB | 6 |
| misalignment | Shaft misalignment | raw | 2× grows relative to 1× versus baseline: P_2 ≥ 10 dB, −d12 ≥ 6 dB, L_2 ≥ L_1 − 6 dB | 6 |
| mechanical-looseness | Mechanical looseness | raw | ≥ 3 new strong harmonics (2×–10×) versus baseline, or a new 0.5×/1.5×/2.5× | 6 |
| rotor-blade-defect | Rotor or blade defect (once-per-revolution disturbance) | envelope | comb of peaks at k·g, k = 1..6, g searched in [0.3, 1.15]·fr; comb ≥ 80, odd harmonics ≥ 10 dB; no baseline needed | 6 |

## License
MIT. See [LICENSE](LICENSE).
