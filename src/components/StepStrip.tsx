export const STEP_LABELS = ['1 · choose', '2 · listen', '3 · verdict'] as const

export interface StepStripProps {
  /** Active step: 1, 2 or 3. */
  current: 1 | 2 | 3
}

export function StepStrip({ current }: StepStripProps) {
  return (
    <ol className="step-strip" aria-label="Steps">
      {STEP_LABELS.map((label, i) => (
        <li key={label} aria-current={i + 1 === current ? 'step' : undefined}>
          {label}
        </li>
      ))}
    </ol>
  )
}
