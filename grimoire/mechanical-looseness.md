---
id: mechanical-looseness
name: Mechanical looseness
family: shaft
domain: raw
needs_baseline: true
signature:
  frequency: "harmonic series k*fr, k = 1..10, plus half orders 0.5x, 1.5x, 2.5x"
  harmonics: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  rule: "strong(k) := P_k >= 8 dB AND L_k >= L_1 - 20 dB. Fire if (count of strong k in 2..10) - (same count in baseline) >= 3, OR any half order h in {0.5, 1.5, 2.5} is strong now while P_h < 3 dB in baseline. When it fires it ranks first; imbalance/misalignment become 'also possible'."
severity:
  watch_db: 6
  alarm_db: 10
ghost:
  recipe: "healthy background with 1x and 2x raised by U(0.02, 0.08) each, plus orders k = 3..10 with amplitude U(0.02, 0.08) (random phase) and 0.04*sin(2*pi*0.5*fr*t); baseline = healthy, different seed, gain change up to ±6 dB, ambient SNR varying"
  speed_rpm: [600, 2900]
  snr_db: [-5, 10]
---

## What the Banshee hears
A rattling, "busy" sound: a long comb of peaks at every multiple of the running speed, sometimes with peaks
at half-multiples (0.5×, 1.5×, 2.5×) that were not there before.

## Why it happens
Loose hold-down bolts, a cracked base or frame, a bearing loose in its housing or on its shaft, worn fits.
Parts start to hit and separate once per revolution, which creates many harmonics.

## What to do
1. Stop safely; check and torque all hold-down and housing bolts.
2. Inspect the base/frame and grout for cracks.
3. Check the bearing fits (housing and shaft) at the next stop.
4. Re-record and save a new healthy fingerprint.

## Notes for the detector
- Uses prominence counts (gain-invariant), so a different phone position does not fake looseness.
- Bearing damage in late stages can also raise many harmonics; if a bearing finding exists, mention both.
- Validated speed range is 600–2900 rpm. Known limitation: on 2-pole motors above ~2900 rpm (50 Hz grid) 2× falls on the 100 Hz mains hum, so L_2 is unreliable and ratio rules involving 2× lose sensitivity; this range is not covered by the property tests.
- Severity (engineer decision): *watch* when 3–4 new strong orders appear versus the baseline, *alarm* when 5 or more do, or when a new half-order (0.5×, 1.5×, 2.5×) appears.
- Needs a baseline; without one the detector stays silent. When it fires it ranks first; imbalance and misalignment are then listed only as 'also possible'.
- Order levels are comparable only at the same shaft speed: the baseline comparison runs only if the measured speed is within 3 % of the fingerprint's speed. Otherwise the detector stays silent and the diagnosis says so.
