# banshee
Hear the wail before the machine dies — phone-based machine fault diagnosis, built with Kiro

## Fault catalog

| id | name | domain | signature | properties |
|---|---|---|---|---|
| bearing-outer-race | Rolling bearing: outer race defect | envelope | BPFO = n/2 · fr · (1 − (d/D)·cos φ), searchScore above CFAR threshold | 7 |
| bearing-inner-race | Rolling bearing: inner race defect | envelope | BPFI = n/2 · fr · (1 + (d/D)·cos φ), searchScore above CFAR threshold, ±1× sidebands as evidence | 8 |
| imbalance | Imbalance (unbalance) | raw | 1× grows relative to 2× versus baseline: P_1 ≥ 10 dB and d12 ≥ 6 dB | 6 |
| misalignment | Shaft misalignment | raw | 2× grows relative to 1× versus baseline: P_2 ≥ 10 dB, −d12 ≥ 6 dB, L_2 ≥ L_1 − 6 dB | 6 |
| mechanical-looseness | Mechanical looseness | raw | ≥ 3 new strong harmonics (2×–10×) versus baseline, or a new 0.5×/1.5×/2.5× | 6 |
| rotor-blade-defect | Rotor or blade defect (once-per-revolution disturbance) | envelope | comb of peaks at k·g, k = 1..6, g searched in [0.3, 1.15]·fr; comb ≥ 80, odd harmonics ≥ 10 dB; no baseline needed | 6 |
