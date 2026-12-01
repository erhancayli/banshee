---
inclusion: always
---

# Structure

    .kiro/
      steering/               # project rules (always / fileMatch / manual)
      agents/                 # custom agents: fault-engineer, dsp-auditor
      settings/mcp.json       # MCP servers (Playwright for end-to-end browser checks)
      specs/                  # created by Kiro (dsp-core, seance-ui, ...)
    powers/
      banshee-grimoire/       # our own Kiro Power: skills to write grimoire pages and summon detectors
    grimoire/                 # fault knowledge base: one Markdown page per fault (source of truth for detectors)
      _TEMPLATE.md
    scripts/
      make-samples.ts         # writes demo WAVs to public/samples using the ghost simulator (run with tsx)
      guard-golden.mjs        # fails if tests/golden changed since the last commit (used by npm run check)
    public/
      samples/                # demo recordings (real + simulated) + samples.json manifest
    src/
      types.ts
      dsp/                    # pure math: fft, welch, envelope, prominence, cfar, speed, kinematics, features. No DOM.
      ghosts/                 # seeded fault simulator (one recipe per grimoire page)
      detectors/              # one file per grimoire page + registry.ts
      audio/                  # mic capture (AudioWorklet), file decode, quality gates
      workers/                # analyze.worker.ts
      components/             # Spectrogram (canvas), SpectrumChart (SVG), FindingCard, HealthSpirit, ...
      pages/                  # Seance (home/listen), MachineCard, Diagnosis, GhostLab, Grimoire, History
      styles/
      App.tsx, main.tsx
    tests/
      unit/                   # fast example-based tests
      properties/             # property tests generated per detector
      golden/                 # protected golden properties from tech.md (do not weaken)
    vitest.config.ts          # fast suite (PROPERTY_RUNS=5)
    vitest.full.config.ts     # full suite (PROPERTY_RUNS=25)
    README.md

Conventions:
- Functional React components and hooks; no global state library.
- Small files, named exports, no default exports except React pages.
- Every grimoire page id == detector file name == ghost recipe name == property test name.
- Commit after each completed task with a clear message.
- The machine is Windows: every command must work in PowerShell.
