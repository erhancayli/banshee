---
name: summon-detector
description: Turn a grimoire page (grimoire/<id>.md) into a seeded ghost recipe, a detector and property-based tests, then verify them.
---

# Summon a detector from a grimoire page

Project layout expected: `src/dsp/` (shared primitives), `src/ghosts/`, `src/detectors/` (+ `registry.ts`),
`tests/properties/`, `tests/golden/` (protected), `src/types.ts` (`Detector`, `Analysis`, `Features`, `Finding`).

## Step 1: Read the page
Read `grimoire/<id>.md`. If a formula, rule, threshold or range is missing or ambiguous, stop and ask the engineer.

## Step 2: Ghost recipe
Create `src/ghosts/<id>.ts`: a seeded (mulberry32) function that adds this fault to the healthy background,
parameterized by speed, severity, SNR, overall gain and noise seed.

## Step 3: Detector
Create `src/detectors/<id>.ts` implementing `Detector` using only shared primitives. Fill `explanation` and
`action` from the page. Register it in `src/detectors/registry.ts`.

## Step 4: Property tests
Create `tests/properties/<id>.property.test.ts` with fast-check, `{ numRuns: Number(process.env.PROPERTY_RUNS ?? 25), seed: 42 }`:
- its own ghost is detected and ranked first across the page's speed and SNR ranges;
- healthy ghosts (with gain change up to ±6 dB) trigger it at most once in 50 seeded runs;
- ghosts of the other registered faults do not rank it first.

## Step 5: Verify
Run `npx vitest run tests/properties/<id>.property.test.ts tests/golden`, fix the detector until green, then
`npx vitest run --config vitest.full.config.ts tests/properties/<id>.property.test.ts`. Never edit `tests/golden/`.

## Step 6: Document
Add the fault to the "Fault catalog" table in `README.md` and report: files created, properties verified,
limitations found.
