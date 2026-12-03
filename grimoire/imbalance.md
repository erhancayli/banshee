---
id: imbalance
name: Imbalance (unbalance)
family: shaft
domain: raw
needs_baseline: true
signature:
  frequency: "1x = fr"
  harmonics: [1]
  rule: "P_1 >= 10 dB AND d12 >= watch_db, where d12 = (L_1 - L_2) - (L_1b - L_2b) (1x grew relative to 2x since baseline); severity from d12"
severity:
  watch_db: 6
  alarm_db: 10
ghost:
  recipe: "healthy background with the 1x amplitude raised from 0.05 to 0.05 + A (same phase), A in [0.1, 0.4]; baseline = same machine with A = 0, different noise seed, gain change up to ±6 dB, ambient SNR varying"
  speed_rpm: [600, 2900]
  snr_db: [-5, 10]
---

## What the Banshee hears
A strong, steady hum at exactly the running speed (1×). Compared with the machine's healthy fingerprint,
the 1× peak has grown much more than anything else.

## Why it happens
Mass is not evenly distributed around the rotation axis: dirt or product build-up on fan blades or impellers,
a lost balance weight, a broken or eroded blade, a bent shaft, or parts assembled off-center.
The force grows with the square of speed, so imbalance hurts more at high rpm.

## What to do
1. Stop safely and look for build-up, damage or missing parts on the rotor; clean it.
2. Check that couplings, pulleys and fans are tight and centered.
3. If it persists, have the rotor field-balanced.
4. Re-record after the fix and save a new healthy fingerprint.

## Notes for the detector
- On a 50 Hz grid, 2-pole motors (~2940–3000 rpm) put 2× on top of the 100 Hz mains hum. The two beat together, so
  L_2 (and therefore d12) is unreliable there; say so in the result instead of trusting the ratio.
- Misalignment and looseness also raise 1×; imbalance is when 1× rises clearly more than 2×.
- Use the ratio d12 (same-recording comparison), never raw levels: phone position and ambient noise change
  between recordings.
- Without a baseline only show the informational signature card (dominant 1×), never an alarm.
- Validated speed range is 600–2900 rpm. Known limitation: on 2-pole motors above ~2900 rpm (50 Hz grid) 2× falls on the 100 Hz mains hum, so L_2 is unreliable and ratio rules involving 2× lose sensitivity; this range is not covered by the property tests.
- Severity (engineer decision): *watch* when d12 >= watch_db, *alarm* when d12 >= alarm_db. Needs a baseline; without one the detector stays silent.
- Order levels are comparable only at the same shaft speed: the baseline comparison runs only if the measured speed is within 3 % of the fingerprint's speed. Otherwise the detector stays silent and the diagnosis says so.
