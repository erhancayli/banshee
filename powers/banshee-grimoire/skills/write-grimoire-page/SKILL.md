---
name: write-grimoire-page
description: Interview a mechanical engineer about a machine fault and write a precise, testable grimoire page (grimoire/<id>.md) that BANSHEE can turn into a detector.
---

# Write a grimoire page

A grimoire page is the engineer's knowledge in plain English plus a few precise fields. Code is generated from it,
so every number must be explicit. Use `grimoire/_TEMPLATE.md` as the structure.

## Step 1: Interview (ask one question at a time, keep it short)
1. What is the fault called, and on which machines does it occur?
2. Where does it show: raw spectrum (shaft/flow/gear/electrical orders) or envelope spectrum (impacts, bearings)?
3. The frequency signature as a formula in `fr` (shaft Hz), `lineHz`, `blades`, `teeth`, `BPFO`, `BPFI`.
   Which harmonics? Any sidebands?
4. Can it be judged without a healthy baseline, or only as a change versus the baseline?
5. What should a technician check or do, from quick checks to repair?
6. What can it be confused with?

## Step 2: Turn the answers into a rule that is robust on a phone
- Use only shared primitives: `prom(f0)`, `searchScore(fp)`, the CFAR threshold, order features (`L_k`, `P_k`),
  baseline features (`L_kb`, `P_kb`).
- Baseline comparisons must use ratios between orders of the same recording (phone position and ambient noise
  change between recordings). Never compare raw absolute levels.
- Give numeric thresholds (dB), the speed range (rpm) and the SNR range (dB) the detector must handle.
- Describe how to simulate the fault (ghost recipe) on top of the healthy background.

## Step 3: Write the page
- File: `grimoire/<kebab-case-id>.md`, frontmatter exactly like `_TEMPLATE.md`, then the four sections:
  "What the Banshee hears", "Why it happens", "What to do", "Notes for the detector".
- Plain language for technicians; precise numbers in the frontmatter.
- Read it back to the engineer and fix anything they correct.

## Step 4: Summon
Saving a new page in `grimoire/` triggers the project's `grimoire-summoner` hook, which runs the summon workflow.
If that hook is not installed, run the `summon-detector` skill for the new page.
