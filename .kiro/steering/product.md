---
inclusion: always
---

# Product: BANSHEE — hear the wail before the machine dies

## One-line pitch
Point your phone's microphone at a running motor, pump, fan or gearbox. BANSHEE listens, finds the
fault frequencies hidden in the sound (bearing damage, imbalance, misalignment, looseness) and explains
in plain language what is wrong, how sure it is, and what to do — before the machine fails.

## The story (Resurrection category)
In Irish folklore the banshee wails to warn that a death is coming. Machines wail too, long before they die —
but only master mechanics could hear it. For generations they diagnosed machines by ear, pressing a simple
listening rod (the mechanic's stethoscope) against a bearing housing. That craft is disappearing with them, and
the vibration analyzers that replaced it are expensive and need specialists.
BANSHEE resurrects the master mechanic's ear in every phone, powered by modern signal processing.

## Why it matters (Potential Impact)
- Unplanned downtime costs the world's 500 largest companies about $1.4 trillion a year (Siemens, True Cost of Downtime 2024).
- Bearings are the single largest cause of electric motor failure (44 % in the IEEE-IAS survey; 41 % in the EPRI study).
- Small workshops, farms (irrigation pumps), building HVAC technicians and plants in developing countries have no
  vibration program at all — but every technician has a phone.

## Users
1. Maintenance technicians doing walk-around checks.
2. Small factory / workshop owners with no reliability engineer.
3. Engineering students learning machinery diagnostics (Ghost Lab).

## Core experience (MVP — must ship)
1. **Machine card** — name, type, nominal speed (rpm), grid frequency (50/60 Hz), optional bearing geometry
   (presets + custom), optional fan blade count.
2. **Listen (the séance)** — 10-second recording from the microphone (or upload an audio file). Live spectrogram
   rising like ghostly mist while recording. Clear placement guidance.
3. **The Banshee speaks (diagnosis)** — health state: *Silent* (healthy) / *Whispering* (watch) / *Wailing* (alarm).
   Each finding shows: plain-language explanation, confidence, evidence (marked peaks on the spectrum and
   envelope spectrum), recommended action. Always honest: show uncertainty, never claim more than the evidence.
4. **Measured speed** — BANSHEE estimates the real shaft speed from the sound and shows it.
5. **Healthy fingerprint (baseline)** — save a recording of the machine when healthy; later recordings are compared
   order by order (dB change). This is the most reliable way to judge severity with an uncalibrated microphone.
6. **Ghost Lab** — a fault simulator that synthesizes realistic faulty-machine sounds (imbalance, misalignment,
   bearing outer/inner race defects at any speed and noise level), plays them, and analyzes them. Used for teaching,
   demos and automated testing.
7. **Grimoire** — the fault knowledge base. Every fault type is one Markdown page written in plain English by an
   engineer (`grimoire/*.md`). Kiro turns each page into a detector plus property-based tests (see `summon.md`).
   The app renders the grimoire so users can read why a fault happens and what to do.
8. **Engineer mode** toggle — switches the spooky narrative to exact numbers (frequencies, prominence in dB,
   adaptive threshold, selected band, kurtosis).

## Nice to have (only if time remains)
- Printable one-page report per machine ("Banshee report").
- Trend chart per machine across recordings.
- Offline support (PWA).

## Design language
- Dark, misty, Celtic-gothic but professional: deep night blue / charcoal background, spectral teal-green glow,
  bone-white text, one accent red reserved for *Wailing*. No cartoon ghosts, no clip-art.
- The spectrogram is the hero visual: rendered as glowing mist rising upward.
- Signature moment: when a fault is found, its peaks light up on the spectrum and a soft wail animation plays
  (visual only by default; sound is opt-in).
- Mobile-first (it is used standing next to a machine), large touch targets, works one-handed.
- Accessibility: WCAG AA contrast, all states also conveyed by text and icons, not only color.
- No trademarks, no copyrighted images or music. All visuals are generated with CSS/SVG/canvas.

## Honesty rules
- BANSHEE is a screening tool. Critical machines must be confirmed by a vibration specialist; say so in the UI.
- If the recording is too quiet, clipped or too short, say so instead of guessing.
- Simulated (Ghost Lab) results are always labeled as simulated.
