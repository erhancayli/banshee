---
inclusion: fileMatch
fileMatchPattern: ["grimoire/**/*.md", "src/detectors/**/*.ts", "src/ghosts/**/*.ts", "tests/properties/**/*.ts"]
---

# Mechanical fault domain knowledge (written by a mechanical engineer)

## Vocabulary
- **fr**: shaft rotation frequency in Hz = rpm / 60. "1×" = fr, "2×" = 2·fr, "0.5×" = fr/2.
- **Orders**: frequencies expressed as multiples of fr. Machine faults are recognized by their pattern of orders.
- **Envelope (demodulated) spectrum**: reveals the repetition rate of impacts (bearing defects) hidden under
  high-frequency ringing. Raw spectrum is for shaft faults; envelope spectrum is for bearing faults.
- **dB change vs baseline**: +6 dB = amplitude doubled; +10 dB ≈ 3.2×; +20 dB = 10×.

## Signature table (the patterns detectors must look for)
| Fault | Where | Pattern |
|---|---|---|
| Imbalance | raw | 1× dominant; 2×, 3× much lower; grows with speed² |
| Misalignment | raw | 2× high (≥ half of 1×, often larger), 1× and 3× present; strongest axially |
| Mechanical looseness | raw | many harmonics of 1× (up to 10×), sub-harmonics 0.5×, 1.5×, 2.5× |
| Bearing outer race | envelope | BPFO and its harmonics, usually without sidebands |
| Bearing inner race | envelope | BPFI and harmonics, with ±1× sidebands (modulated by rotation) |
| Electrical (motor) | raw | 2 × line frequency (100 Hz on a 50 Hz grid) elevated |
| Blade / vane pass | raw | blades × 1× — normal, becomes a fault only if it grows vs baseline |
| Gear mesh | raw | teeth × 1× with sidebands at ±1× of the faulty gear |

## Limits of a phone microphone (state them honestly in the UI)
- Airborne/structure-borne sound, not calibrated vibration: absolute amplitude means little; use patterns and
  baseline changes.
- Phone microphones roll off below ~50–100 Hz; the 1× of slow machines may be weak — rely on harmonics.
- Keep the same phone position for baseline comparisons: touch the bottom edge of the phone (where the
  microphone is) lightly to the bearing housing, or hold it 2–3 cm away.

## Writing style for explanations and actions
- Explanation: 1–2 sentences a technician understands, then the evidence ("peak at 86.6 Hz = outer race
  defect frequency, 14 dB above the noise floor, with 2nd and 3rd harmonics").
- Action: concrete and safe ("Check lubrication; plan bearing replacement at the next stop; re-check in 1 week").
- Never invent certainty. Always recommend confirmation by a specialist for critical machines.
