---
id: bearing-outer-race
name: Rolling bearing — outer race defect
family: bearing
domain: envelope
needs_baseline: false
signature:
  frequency: "BPFO = n/2 * fr * (1 - (d/D)*cos(phi))"
  harmonics: [1, 2, 3]
  rule: "searchScore(envelope, BPFO) > CFAR threshold (tech.md step 9) AND it is the best bearing candidate"
severity:
  watch_db: 6          # with a baseline: growth of the BPFO envelope peak
  alarm_db: 10
ghost:
  recipe: "tech.md ghost simulator, bearing impacts at BPFO, no amplitude modulation"
  speed_rpm: [600, 3000]
  snr_db: [-10, 10]
---

## What the Banshee hears
A fast, regular ticking hidden under the machine's noise — like a tiny hammer striking a bell. Each tick is a
ball rolling over a spall (a damaged spot) on the outer ring. The ticks repeat at the outer race defect frequency
(BPFO), which BANSHEE computes from the bearing geometry and the measured speed.

## Why it happens
Fatigue spalling at the end of bearing life, poor or contaminated lubrication, overload, misalignment,
incorrect mounting, or electrical discharge damage in inverter-driven motors.

## What to do
1. Check lubrication (amount, condition, contamination); do not over-grease.
2. Look for root causes: misalignment, imbalance, overload.
3. Plan the bearing replacement at the next planned stop; re-check weekly until then.
4. If the Banshee is wailing (high confidence) on a critical machine, have a specialist confirm and plan soon.

## Notes for the detector
- No sidebands are expected (the outer ring does not rotate). Sidebands at ±1× point to the inner race instead.
- Needs bearing geometry; without it, say that bearing checks are disabled for this machine.
