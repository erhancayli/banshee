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
but only trained ears could hear it.
- In the steam age, **wheeltappers** at railway stations walked the length of waiting trains striking each wheel
  with a long-handled hammer: a sound wheel rings true, a cracked one sounds dull. They also felt the axle boxes
  for hot bearings. Planned maintenance and trackside detectors have made the job largely redundant.
- In workshops, master mechanics pressed a listening rod (the mechanic's stethoscope) against bearing housings
  and diagnosed machines by ear. That craft is retiring with them, and the vibration analyzers that replaced it are
  expensive and need specialists.
BANSHEE resurrects this obsolete art of acoustic inspection — the wheeltapper's and the master mechanic's ear —
in every phone, powered by modern signal processing.

## Why it matters (Potential Impact)
- Unplanned downtime costs the world's 500 largest companies about $1.4 trillion a year (Siemens, True Cost of Downtime 2024).
- Bearings are the single largest cause of electric motor failure (44 % in the IEEE-IAS survey; 41 % in the EPRI study).
- Small workshops, farms (irrigation pumps), building HVAC technicians and plants in developing countries have no
  vibration program at all — but every technician has a phone.

## Users
1. Maintenance technicians doing walk-around checks.
2. Small factory / workshop owners with no reliability engineer.
3. Engineering students learning machinery diagnostics (Ghost Lab).

## Focus (judges value simple, focused solutions)
The main flow is three steps and must stay that obvious: **choose a machine or a sample → listen → verdict**.
Everything else (Ghost Lab, Grimoire, Engineer mode, baselines management) lives one level down in a menu.

## Built to outlive the hackathon
Open source (MIT). The grimoire is a community knowledge base: any engineer can add a fault page by pull request,
and the `banshee-grimoire` Kiro Power lets other teams install the same "write a page → get a tested detector"
workflow in their own projects.

## Core experience (MVP — must ship)
1. **Machine card** — name, type, nominal speed (rpm), grid frequency (50/60 Hz), optional bearing geometry
   (presets + custom), optional fan blade count.
2. **Listen (the séance)** — 10-second recording from the microphone (or upload an audio file). Live spectrogram
   rising like ghostly mist while recording. Clear placement guidance.
3. **The Banshee speaks (diagnosis)** — health state: *Silent* (healthy) / *Whispering* (watch) / *Wailing* (alarm).
   Each finding shows: plain-language explanation, confidence, evidence (marked peaks on the spectrum and
   envelope spectrum), recommended action. Always honest: show uncertainty, never claim more than the evidence.
4. **Measured speed** — BANSHEE estimates the real shaft speed from the sound and shows it with its confidence.
   When confidence is low it says so and uses the nameplate speed instead of pretending.
5. **Healthy fingerprint (baseline)** — save the machine's features when it is healthy; later recordings are compared
   with ratio-based rules (how much one order grew relative to another), which ignore phone position and ambient
   noise. This is the most reliable way to judge severity with an uncalibrated microphone.
6. **Ghost Lab** — a fault simulator that synthesizes realistic faulty-machine sounds (imbalance, misalignment,
   bearing outer/inner race defects at any speed and noise level), plays them, and analyzes them. Used for teaching,
   demos and automated testing.
7. **Grimoire** — the fault knowledge base. Every fault type is one Markdown page written in plain English by an
   engineer (`grimoire/*.md`). Kiro turns each page into a detector plus property-based tests (see `summon.md`).
   The app renders the grimoire so users can read why a fault happens and what to do.
8. **Engineer mode** toggle — switches the spooky narrative to exact numbers (frequencies, prominence in dB,
   adaptive threshold, selected band, kurtosis).
9. **"No machine nearby? Try a sample"** — judges and new users can run a complete diagnosis instantly with bundled
   samples: real recordings made by the team (healthy and faulty) and simulated ghosts (clearly labeled).
10. **Private by design** — all analysis runs on the device; audio never leaves the phone (important for factories).

## Nice to have (only if time remains)
- "Don't know the speed?" — wide search 300–3,600 rpm, result shown as "estimated — please confirm". Ship it only
  after a property test proves it on ghosts; otherwise ask the user for the nameplate rpm.
- Printable one-page report per machine ("Banshee report").
- Trend chart per machine across recordings.
- Offline support (PWA).

## Design language — "Scare me, then make it easy"
The judges asked for exactly this: a little mischief in the interface (a guiding ghost, error messages that make
people laugh) while it is always obvious what to tap next, plus simple, focused solutions with a clean interface.
- Dark, misty, Celtic-gothic: deep night blue / charcoal background, spectral teal-green glow, bone-white text,
  one accent red reserved for *Wailing*. No clip-art, no copyrighted characters.
- **The guide:** a small original banshee spirit (our own simple SVG: a wisp with two eyes and a flowing tail)
  floats in a corner and guides each step in one short line: "Hold me against the machine. I'm listening…",
  "Shh… the machine is whispering.", "It's wailing. Here's why."
- **Mischievous microcopy for errors**, always followed by the fix:
  too quiet → "Even a ghost can't hear that. Move closer.";
  clipped → "You're shouting at me! Move the phone back a little.";
  too short → "That séance ended too soon. Give me 10 seconds.";
  microphone denied → "I can't hear without ears. Allow the microphone, or try a sample."
- One primary button per screen; Engineer mode removes the theatre for professionals.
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
