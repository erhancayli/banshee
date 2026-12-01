---
id: kebab-case-id            # must match the file name
name: Human readable fault name
family: shaft                # shaft | bearing | electrical | flow | gear
domain: raw                  # raw (Welch spectrum) | envelope (envelope spectrum)
needs_baseline: true         # true if severity can only be judged against a healthy fingerprint
signature:
  frequency: "formula in terms of fr, BPFO, BPFI, lineHz, blades, teeth"
  harmonics: [1, 2, 3]
  rule: "precise detection rule using prom(), searchScore(), CFAR threshold, order features L_k/P_k; baseline comparisons only as ratios between orders of the same recording (e.g. d12)"
severity:
  watch_db: 6
  alarm_db: 10
ghost:
  recipe: "how to synthesize this fault on top of the healthy background"
  speed_rpm: [600, 3000]
  snr_db: [-10, 10]
---

## What the Banshee hears
Plain-language description of the sound/pattern.

## Why it happens
Typical root causes.

## What to do
Concrete, safe actions, from quick checks to repair. Always: confirm critical machines with a specialist.

## Notes for the detector
Edge cases, things that can be confused with this fault.
