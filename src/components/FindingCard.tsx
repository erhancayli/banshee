import type { Finding } from '../types'

export interface FindingCardProps {
  finding: Finding
  engineerMode?: boolean
}

export function FindingCard({ finding, engineerMode = false }: FindingCardProps) {
  const raw = Number.isFinite(finding.confidence) ? finding.confidence : 0
  const percent = Math.round(Math.min(1, Math.max(0, raw)) * 100)
  const severity = finding.severity ?? 'watch'

  return (
    <article
      className={`panel finding-card finding-${severity}`}
      data-fault-id={finding.faultId}
    >
      <h3>{finding.name}</h3>
      <p>{finding.explanation}</p>

      <div className="confidence">
        <span id={`conf-${finding.faultId}`}>Confidence {percent}%</span>
        <div
          className="confidence-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-labelledby={`conf-${finding.faultId}`}
        >
          <div className="confidence-fill" style={{ width: `${percent}%` }} />
        </div>
      </div>

      <p className="finding-action">
        <strong>What to do: </strong>
        {finding.action}
      </p>

      {engineerMode && (
        <div className="finding-engineer">
          <p>
            Score {finding.score.toFixed(1)} dB · Threshold {finding.threshold.toFixed(1)} dB
          </p>
          <ul>
            {finding.evidence.map((e, i) => (
              <li key={`${e.label}-${i}`}>
                {e.label}: {e.freqHz.toFixed(2)} Hz, prominence {e.promDb.toFixed(1)} dB
              </li>
            ))}
          </ul>
        </div>
      )}

      <a href={`#/grimoire/${encodeURIComponent(finding.faultId)}`}>Read in the Grimoire</a>
    </article>
  )
}
