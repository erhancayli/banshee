---
id: rotor-blade-defect
name: Rotor or blade defect (once-per-revolution disturbance)
family: flow
domain: envelope
needs_baseline: false
signature:
  frequency: "g = once-per-revolution frequency of the affected rotor (normally fr, but drag can slow a small fan a lot, so g is searched in [0.3*fr, 1.15*fr] with step df/4 on the envelope spectrum); peaks at k*g, k = 1..6"
  harmonics: [1, 2, 3, 4, 5, 6]
  rule: "prom_env = prom() on the envelope spectrum. comb(g) = sum_{k=1..6} max(prom_env(k*g) - 6, 0); g* = argmax comb(g). Fire when ALL hold: comb(g*) >= 80; prom_env(k*g*) >= 10 dB for at least 5 of k = 1..6; prom_env(k*g*) >= 10 dB for every odd k in {1, 3, 5}. confidence = clamp((comb(g*) - 80) / 60, 0, 1). If the baseline has envelope data and the same rule already fires on it at g_b, exclude g in [0.85*g_b, 1.15*g_b] from the search (search the rest of [0.3, 1.15]*fr): the machine's own pattern is ignored, a new pattern at a different g is still found. Skip this when the baseline has no envelope data. Without a baseline, when the rule fires, add the note: 'If this machine is healthy, this may be its own normal once-per-revolution pattern: save a healthy fingerprint and listen again.'"
severity:
  watch_db: 10         # mean of prom_env at k = 1, 3, 5 below 20 dB -> watch (every odd harmonic is at least 10 dB)
  alarm_db: 20         # mean of prom_env at k = 1, 3, 5 >= 20 dB -> alarm
ghost:
  recipe: "x = makeHealthy(profile, fs, D, seed, { snrDb }) plus bursts. hp = white Gaussian noise from mulberry32(seed + 11), high-passed by subtracting its own 12-sample moving average. g = fr*U(0.4, 1.0) (slow-down by drag), T = 1/g, pulse(t) = exp(-0.5*(((t mod T) - T/2) / (0.04*T))^2). x[n] += A*hp[n]*pulse(t) with A = U(0.5, 1.0). The detector is given the nominal (unslowed) speed. Validated by the engineer: 40/40 detected at 900-3600 rpm and SNR -2...10 dB, 0/30 false alarms on healthy ghosts, never fires on the bearing, looseness or imbalance ghosts."
  speed_rpm: [900, 3600]
  snr_db: [-2, 10]
---
## What the Banshee hears
A faint, steady "swish" or "flutter" that repeats once per turn, like a flag flapping against the air. The raw
spectrum often shows almost nothing, especially on a phone microphone that is weak below 50 Hz. Hidden in the
high-frequency flow and structure noise, though, the loudness rises and falls once per revolution. The envelope
spectrum shows this as a long comb of peaks at the rotation frequency and its multiples, with the odd multiples
(1x, 3x, 5x) clearly present.
## Why it happens
Something makes one point of the rotor different from the rest: a cracked, bent or fouled blade, tape, a rag or
dirt build-up stuck on a blade or impeller, a loose part on the rotor, or a light rub against the guard or
housing. The drag from the defect can also slow a small fan a lot (a laptop-cooler fan with a paper flag on one
blade dropped from about 1430 rpm to about 640 rpm), so the real rotation frequency can be far below the nameplate.
## What to do
1. Stop the machine safely and lock it out before touching the rotor.
2. Look for anything stuck on the blades or impeller (tape, rags, dirt build-up) and remove it.
3. Check every blade for cracks, bends or missing pieces; replace a damaged rotor, never run it.
4. Turn it by hand: listen and feel for rubbing; check the guard and housing clearance.
5. Re-record. If the comb is gone, save a new healthy fingerprint.
Always confirm critical machines with a vibration specialist. *Watch* (every odd harmonic present, but weaker):
do steps 1 and 2 at the next stop. *Alarm* (strong odd harmonics): do all steps now, and do not run a damaged rotor.
## Notes for the detector
- Works without a baseline: a clean machine has no strong odd-harmonic once-per-revolution comb in the envelope.
- Baseline exclusion: if a baseline with envelope data fires the rule at g_b, g in [0.85*g_b, 1.15*g_b] is left
  out of the comb search, so only a pattern at a different g can fire. `Features.rotorComb` stores the baseline's
  g*, comb(g*) and whether the rule fired. Baselines without it skip the exclusion.
- Field observation (real laptop cooler with two large fans at slightly different speeds, about 25-28 Hz, phone
  on the grille in the airflow): with no paper flag the rule fired at 25.1 Hz, and after saving a healthy
  fingerprint it fired again at 26.9 Hz. The two fans' normal once-per-revolution patterns look like a defect, and
  a +-3 % match against the baseline missed the second fan. Hence the +-15 % exclusion. The paper flag slows the
  fan to about 10.6 Hz, far outside the excluded band, so it is still found. Without a baseline the diagnosis adds
  the note "If this machine is healthy, this may be its own normal once-per-revolution pattern: save a healthy
  fingerprint and listen again."
- Known limit: a real defect whose g lies within 15 % of the baseline's own pattern is not reported.
- Severity: *alarm* if the mean of prom_env at k = 1, 3, 5 is >= 20 dB, otherwise *watch*.
- Validated on real recordings: healthy fan comb 25 (silent); fan with a paper flag comb 141 at 10.6 Hz with 6 of 6
  harmonics >= 10 dB (fires). Speed range 900-3600 rpm, SNR -2...10 dB.
- Search range is [0.3*fr, 1.15*fr], so g is not the nominal speed. Show the found g* (and the rpm it implies) as evidence.
- Confusable with:
  - Mechanical looseness (also a long comb, but in the raw spectrum at k*fr): if both fire, mention both.
  - Bearing outer/inner race faults (an envelope comb too, but at BPFO/BPFI, 3-6 x fr, outside the search range).
  - The normal 2x comb of a motor or fan (weak odd harmonics, so the odd-harmonic rule rejects it).
  - Wind hitting the microphone: keep the phone out of the airflow.
