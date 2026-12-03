import { useMemo, useState } from 'react'
import { useAppState } from '../app/AppState'
import { navigate } from '../app/router'
import { EvidenceChart } from '../components/EvidenceChart'
import type { Marker } from '../components/EvidenceChart'
import { FindingCard } from '../components/FindingCard'
import { HealthBadge } from '../components/HealthBadge'
import { PrimaryButton, SecondaryButton } from '../components/PrimaryButton'
import { QualityMessage } from '../components/QualityMessage'
import { SpiritLine } from '../components/SpiritLine'
import { StepStrip } from '../components/StepStrip'
import { diagnose } from '../detectors/diagnose'
import { bearingKinematics } from '../dsp/kinematics'
import { getBaseline, saveBaseline } from '../storage/machines'
import { qualityProblem } from './diagnosisQuality'

const DISCLAIMER =
  'BANSHEE is a screening tool, not a calibrated vibration analyzer. Confirm critical machines with a vibration specialist.'

const HEALTH_LINE = {
  Silent: 'Shh… the machine is whispering.',
  Whispering: 'Careful… something is stirring. Keep an eye on it.',
  Wailing: "It's wailing. Here's why.",
} as const

const HEALTH_TECH = {
  Silent: 'Health: no findings',
  Whispering: 'Health: watch',
  Wailing: 'Health: alarm',
} as const

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '–'
}

export default function DiagnosisPage() {
  const app = useAppState()
  const { analysis, currentMachine: machine, origin, engineerMode } = app
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'failed'>('idle')

  const baseline = useMemo(() => {
    if (!machine) return undefined
    return origin === 'own' ? getBaseline(machine.id) : app.sampleBaselineFeatures
    // saveState: re-read after a fingerprint was saved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machine, origin, app.sampleBaselineFeatures, saveState])

  const problem = analysis ? qualityProblem(analysis.quality) : null

  const diagnosis = useMemo(() => {
    if (!analysis || !machine || problem) return null
    return diagnose(analysis, machine, baseline, { isSample: origin !== 'own' })
  }, [analysis, machine, baseline, origin, problem])

  if (!analysis || !machine) {
    return (
      <main className="diagnosis">
        <SpiritLine text="Nothing to show yet. Let's listen first." engineerMode={engineerMode} />
        <PrimaryButton onClick={() => navigate('#/')}>Back to start</PrimaryButton>
      </main>
    )
  }

  const own = origin === 'own'
  const retry = () => navigate(own ? `#/listen/${encodeURIComponent(machine.id)}` : '#/')

  const engineerToggle = (
    <label className="engineer-toggle">
      <input
        type="checkbox"
        checked={engineerMode}
        onChange={(e) => app.setEngineerMode(e.target.checked)}
      />{' '}
      Engineer mode
    </label>
  )

  if (problem || !diagnosis) {
    return (
      <main className="diagnosis">
        <h1>The Banshee speaks</h1>
        <StepStrip current={3} />
        <QualityMessage problem={problem ?? 'short'} onRetry={retry} engineerMode={engineerMode} />
        {engineerMode && <QualityNumbers analysis={analysis} />}
        {engineerToggle}
      </main>
    )
  }

  const { findings, health, notes } = diagnosis
  const primary = findings.filter((f) => !f.alsoPossible)
  const also = findings.filter((f) => f.alsoPossible)
  const rpm = Math.round(analysis.speedHz * 60)
  const nameplateRpm = Math.round(machine.rpmNominal)
  const fr = analysis.speedHz

  const rawMarkers: Marker[] = [1, 2, 3].map((k) => ({
    label: `${k}×`,
    freqHz: k * fr,
    accent: 'neutral' as const,
  }))

  const envMarkers: Marker[] = []
  if (machine.bearing) {
    const k = bearingKinematics(machine.bearing, fr)
    envMarkers.push(
      { label: 'BPFO', freqHz: k.BPFO, accent: 'neutral' },
      { label: 'BPFI', freqHz: k.BPFI, accent: 'neutral' },
    )
    for (const f of findings) {
      if (f.family !== 'bearing') continue
      for (const e of f.evidence) {
        envMarkers.push({
          label: e.label,
          freqHz: e.freqHz,
          accent: f.severity === 'alarm' ? 'alarm' : 'watch',
        })
      }
    }
  }

  const simulated = origin !== 'own'
  const cfar = analysis.features.bearing?.threshold

  async function onSave() {
    const ok = saveBaseline(machine!.id, analysis!.features)
    if (ok) app.refreshMachines()
    setSaveState(ok ? 'saved' : 'failed')
  }

  return (
    <main className="diagnosis">
      <h1>The Banshee speaks</h1>
      <StepStrip current={3} />
      <SpiritLine
        text={HEALTH_LINE[health]}
        technicalLabel={HEALTH_TECH[health]}
        engineerMode={engineerMode}
        wailing={health === 'Wailing'}
      />
      <div className={health === 'Wailing' ? 'wail-glow' : undefined}>
        <HealthBadge health={health} />
        {simulated && <span className="tag tag-simulated"> Simulated</span>}
      </div>
      <p>
        {machine.name}
      </p>

      <section className="panel" aria-label="Measured speed">
        <p>
          Measured speed: <strong>{rpm} rpm</strong> (confidence {analysis.speedConfidence})
        </p>
        {analysis.speedConfidence === 'low' && (
          <p>I could not measure the speed, so I used the nameplate speed of {nameplateRpm} rpm.</p>
        )}
      </section>

      <section aria-label="Findings">
        {primary.map((f) => (
          <FindingCard key={f.faultId} finding={f} engineerMode={engineerMode} />
        ))}
        {also.length > 0 && (
          <>
            <h2>Also possible</h2>
            {also.map((f) => (
              <FindingCard key={f.faultId} finding={f} engineerMode={engineerMode} />
            ))}
          </>
        )}
      </section>

      {notes.length > 0 && (
        <section className="panel" aria-label="Notes">
          <ul className="list">
            {notes.map((n, i) => (
              <li key={i}>{n.text}</li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Spectrum">
        <h2>Spectrum</h2>
        <EvidenceChart spectrum={analysis.raw} freqRangeHz={[20, 2000]} markers={rawMarkers} />
      </section>
      <section aria-label="Envelope spectrum">
        <h2>Envelope spectrum</h2>
        {machine.bearing ? (
          <EvidenceChart spectrum={analysis.env} freqRangeHz={[5, 600]} markers={envMarkers} />
        ) : (
          <p>No bearing set for this machine, so there is no bearing envelope to show.</p>
        )}
      </section>

      {engineerMode && (
        <section className="panel" aria-label="Engineer details">
          <h2>Engineer details</h2>
          <p>
            Envelope band {Math.round(analysis.env.band[0])}–{Math.round(analysis.env.band[1])} Hz,
            kurtosis {fmt(analysis.env.kurtosis, 2)}
          </p>
          <p>CFAR threshold: {cfar === undefined ? 'n/a' : `${fmt(cfar)} dB`}</p>
          <QualityNumbers analysis={analysis} />
          <table>
            <thead>
              <tr>
                <th>Order k</th>
                <th>L (dB)</th>
                <th>P (dB)</th>
              </tr>
            </thead>
            <tbody>
              {analysis.features.orders.map((o) => (
                <tr key={o.k}>
                  <td>{o.k}×</td>
                  <td>{fmt(o.levelDb)}</td>
                  <td>{fmt(o.promDb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {own && (
        <div>
          <SecondaryButton onClick={onSave} disabled={saveState === 'saved'}>
            Save as healthy fingerprint
          </SecondaryButton>
          {saveState === 'saved' && <p role="status">Fingerprint saved for {machine.name}.</p>}
          {saveState === 'failed' && <p role="alert">Saving is unavailable in this browser.</p>}
        </div>
      )}

      {engineerToggle}
      <p className="disclaimer">{DISCLAIMER}</p>
      <PrimaryButton onClick={retry}>{own ? 'Listen again' : 'Back to start'}</PrimaryButton>
    </main>
  )
}

function QualityNumbers({ analysis }: { analysis: NonNullable<ReturnType<typeof useAppState>['analysis']> }) {
  const q = analysis.quality
  return (
    <p>
      Quality: duration {fmt(q.durationS)} s, RMS {fmt(q.rmsDbfs)} dBFS, clipped {q.clipped ? 'yes' : 'no'}
    </p>
  )
}
