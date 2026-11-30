---
inclusion: always
---

# Structure

    grimoire/                 # fault knowledge base: one Markdown page per fault (source of truth for detectors)
      _TEMPLATE.md
    src/
      types.ts
      dsp/                    # pure math: fft, welch, envelope, prominence, cfar, speed, kinematics. No DOM.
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
    README.md

Conventions:
- Functional React components and hooks; no global state library.
- Small files, named exports, no default exports except React pages.
- Every grimoire page id == detector file name == ghost recipe name == property test name.
- Commit after each completed task with a clear message.
