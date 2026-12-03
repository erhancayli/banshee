export type HealthState = 'Silent' | 'Whispering' | 'Wailing'

const ICONS: Record<HealthState, string> = {
  Silent: '✓',
  Whispering: '!',
  Wailing: '⚠',
}

export interface HealthBadgeProps {
  health: HealthState
}

export function HealthBadge({ health }: HealthBadgeProps) {
  return (
    <span className={`health-badge health-${health.toLowerCase()}`} data-health={health}>
      <span aria-hidden="true">{ICONS[health]}</span>
      <span>{health}</span>
    </span>
  )
}
