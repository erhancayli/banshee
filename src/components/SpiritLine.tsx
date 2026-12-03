import { Spirit } from './Spirit'

export interface SpiritLineProps {
  /** Narrative line spoken by the Spirit. */
  text: string
  /** Plain technical label shown instead in Engineer mode. */
  technicalLabel?: string
  engineerMode?: boolean
  wailing?: boolean
}

export function SpiritLine({ text, technicalLabel, engineerMode = false, wailing = false }: SpiritLineProps) {
  if (engineerMode) {
    return (
      <div className="spirit-row">
        <p className="tech-label">{technicalLabel ?? text}</p>
      </div>
    )
  }
  return (
    <div className="spirit-row">
      <Spirit wailing={wailing} />
      <p className="spirit-line">{text}</p>
    </div>
  )
}
