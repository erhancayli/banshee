---
id: misalignment
name: Shaft misalignment
family: shaft
domain: raw
needs_baseline: true
signature:
  frequency: "2x = 2*fr (with 1x and 3x)"
  harmonics: [1, 2, 3]
  rule: "P_2 >= 10 dB AND -d12 >= watch_db AND L_2 >= L_1 - 6 dB, where d12 = (L_1 - L_2) - (L_1b - L_2b) (so -d12 = how much 2x grew relative to 1x); severity from -d12"
severity:
  watch_db: 6
  alarm_db: 10
ghost:
  recipe: "healthy background with the 2x amplitude raised from 0.03 to 0.03 + A (same phase), A in [0.08, 0.3]; baseline = same machine with A = 0, different noise seed, gain change up to ±6 dB, ambient SNR varying"
  speed_rpm: [600, 2900]
  snr_db: [-5, 10]
---

## What the Banshee hears
A strong component at twice the running speed (2×). It has grown since the healthy fingerprint and is now
at least half as strong as the 1× component — often stronger.

## Why it happens
The two shafts joined by a coupling are not on the same axis (offset or angular), a "soft foot" (one foot of the
motor not sitting flat), thermal growth, or a worn/damaged coupling. It loads bearings and seals and is a
common hidden cause of repeated bearing failures.

## What to do
1. Check the coupling for wear, cracks or missing elements.
2. Check for soft foot and loose hold-down bolts.
3. Re-align the shafts (laser alignment if available).
4. Re-record and save a new healthy fingerprint.

## Notes for the detector
- If many harmonics rise together, prefer mechanical looseness.
- In fan/pump machines with 2 blades/vanes, blade pass also falls on 2×: mention this possibility.
- 2-pole motors on a 50 Hz grid run at ~2950–2990 rpm, so 2× (≈ 98–99.7 Hz) sits next to the 100 Hz magnetic hum.
  The hum adds a constant level to 2×, which makes misalignment less sensitive on these machines: say so in the
  explanation when 2× is within 2 Hz of a hum line.
- Validated speed range is 600–2900 rpm. Known limitation: on 2-pole motors above ~2900 rpm (50 Hz grid) 2× falls on the 100 Hz mains hum, so L_2 is unreliable and ratio rules involving 2× lose sensitivity; this range is not covered by the property tests.
- Severity (engineer decision): *watch* when -d12 >= watch_db, *alarm* when -d12 >= alarm_db. Needs a baseline; without one the detector stays silent.
- Order levels are comparable only at the same shaft speed: the baseline comparison runs only if the measured speed is within 3 % of the fingerprint's speed. Otherwise the detector stays silent and the diagnosis says so.
