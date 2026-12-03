import { SecondaryButton } from './PrimaryButton'

export type QualityProblem = 'quiet' | 'clipped' | 'short'

export const QUALITY_TEXT: Record<QualityProblem, string> = {
  quiet: "Even a ghost can't hear that. Move closer.",
  clipped: "You're shouting at me! Move the phone back a little.",
  short: 'That séance ended too soon. Give me 10 seconds.',
}

const QUALITY_TECH: Record<QualityProblem, string> = {
  quiet: 'Recording too quiet (RMS below -60 dBFS).',
  clipped: 'Recording clipped (more than 0.1 % of samples at full scale).',
  short: 'Recording too short (less than 8 s).',
}

export interface QualityMessageProps {
  problem: QualityProblem
  onRetry: () => void
  engineerMode?: boolean
}

export function QualityMessage({ problem, onRetry, engineerMode = false }: QualityMessageProps) {
  return (
    <div className="panel quality-message" role="alert">
      <p>
        <span aria-hidden="true">⚠ </span>
        {engineerMode ? QUALITY_TECH[problem] : QUALITY_TEXT[problem]}
      </p>
      <SecondaryButton onClick={onRetry}>Try again</SecondaryButton>
    </div>
  )
}
