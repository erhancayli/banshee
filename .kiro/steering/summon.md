---
inclusion: manual
---

# /summon — turn a grimoire page into a working, tested detector

Usage: `/summon <grimoire-id>` (for example `/summon bearing-outer-race`).
Also run this workflow automatically whenever a new file appears in `grimoire/`.

Steps — do all of them, in order:
1. Read `grimoire/<id>.md`. Use the frontmatter (signature, domain, harmonics, rules, severity) and the text.
   If something needed is missing or ambiguous, stop and ask the engineer instead of guessing.
2. Create `src/ghosts/<id>.ts`: a seeded recipe that adds this fault to the healthy background from tech.md,
   parameterized by speed, severity and SNR.
3. Create `src/detectors/<id>.ts` implementing `Detector` from `src/types.ts`, using only the shared DSP primitives
   (`prom`, `searchScore`, CFAR threshold, orders, baseline deltas). Fill `explanation` and `action` from the page.
4. Register it in `src/detectors/registry.ts`.
5. Create `tests/properties/<id>.property.test.ts` with fast-check
   (`{ numRuns: Number(process.env.PROPERTY_RUNS ?? 25), seed: 42 }`):
   - its own ghost is detected and ranked first for the page's stated speed and SNR ranges;
   - healthy ghosts never trigger it (≤ 1 hit in 50 seeded runs);
   - ghosts of the other registered faults do not rank it first.
6. Run `npx vitest run tests/properties/<id>.property.test.ts tests/golden` (fast config). Fix the detector until
   green, then confirm with `npx vitest run --config vitest.full.config.ts tests/properties/<id>.property.test.ts`.
   Never weaken golden tests.
7. Update the "Fault catalog" table in `README.md` (id, name, domain, signature, number of properties).
8. Reply with a short summary: files created, properties verified, any limitation found.
