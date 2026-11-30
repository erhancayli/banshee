---
id: bearing-inner-race
name: Rolling bearing — inner race defect
family: bearing
domain: envelope
needs_baseline: false
signature:
  frequency: "BPFI = n/2 * fr * (1 + (d/D)*cos(phi))"
  harmonics: [1, 2, 3]
  rule: "searchScore(envelope, BPFI) > CFAR threshold (tech.md step 9) AND it is the best bearing candidate; report sidebands at BPFI ± fr as extra evidence when prom >= 6 dB"
severity:
  watch_db: 6
  alarm_db: 10
ghost:
  recipe: "tech.md ghost simulator, bearing impacts at BPFI, impact amplitude 0.6 + 0.4*cos(2*pi*fr*t_i)"
  speed_rpm: [600, 3000]
  snr_db: [-10, 10]
---

## What the Banshee hears
Regular ticking at the inner race defect frequency (BPFI) whose loudness rises and falls once per revolution,
because the damaged spot on the inner ring rotates in and out of the loaded zone. In the envelope spectrum this
shows as BPFI with side peaks spaced by the running speed.

## Why it happens
Same root causes as outer race damage: fatigue, lubrication problems, overload, misalignment, poor fits or
mounting damage, electrical discharge.

## What to do
1. Check lubrication and look for root causes (misalignment, imbalance, overload).
2. Plan the bearing replacement at the next planned stop; re-check weekly until then.
3. On a critical machine with high confidence, have a specialist confirm and plan the replacement soon.

## Notes for the detector
- The ±1× sidebands are what separate it from an outer race defect; show them in the evidence.
- Needs bearing geometry; without it, say that bearing checks are disabled for this machine.
