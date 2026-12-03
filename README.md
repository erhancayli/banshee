# banshee
Hear the wail before the machine dies — phone-based machine fault diagnosis, built with Kiro

## Fault catalog

| id | name | domain | signature | properties |
|---|---|---|---|---|
| bearing-outer-race | Rolling bearing: outer race defect | envelope | BPFO = n/2 · fr · (1 − (d/D)·cos φ), searchScore above CFAR threshold | 7 |
| bearing-inner-race | Rolling bearing: inner race defect | envelope | BPFI = n/2 · fr · (1 + (d/D)·cos φ), searchScore above CFAR threshold, ±1× sidebands as evidence | 8 |
