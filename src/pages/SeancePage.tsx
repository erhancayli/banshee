import { useEffect, useRef, useState } from 'react'
import { PrimaryButton, SecondaryButton } from '../components/PrimaryButton'
import { SpiritLine } from '../components/SpiritLine'
import { StepStrip } from '../components/StepStrip'
import { useAppState } from '../app/AppState'
import { navigate } from '../app/router'
import { loadSample } from '../audio/loader'
import type { SampleManifestEntry } from '../audio/loader'
import { AnalysisClient, analyzeBaselineFeatures } from '../workers/client'
import type { Analysis } from '../types'

export interface SeancePageProps {
  /** True when the route was unknown: the Spirit says so. */
  notFound?: boolean
}

const HOME_LINE = "Machines wail long before they die. Hold me against one and I'll tell you what I hear."
const NOT_FOUND_LINE = "I looked everywhere, but that page isn't haunted by anything. Let's start over."

export default function SeancePage({ notFound = false }: SeancePageProps) {
  const app = useAppState()
  const [samples, setSamples] = useState<SampleManifestEntry[] | null>(null)
  const [samplesFailed, setSamplesFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const clientRef = useRef<AnalysisClient | null>(null)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    let cancelled = false
    fetch('samples/samples.json')
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<unknown>
      })
      .then((data) => {
        if (cancelled) return
        if (!Array.isArray(data)) throw new Error('bad manifest')
        setSamples((data as SampleManifestEntry[]).filter((s) => !s.isBaseline))
      })
      .catch(() => {
        if (!cancelled) setSamplesFailed(true)
      })
    return () => {
      cancelled = true
      aliveRef.current = false
      clientRef.current?.dispose()
      clientRef.current = null
    }
  }, [])

  async function runSample(entry: SampleManifestEntry) {
    if (busy) return
    setBusy(true)
    setError(null)
    const client = (clientRef.current ??= new AnalysisClient())
    try {
      const baseline = await analyzeBaselineFeatures(
        client,
        entry.baseline,
        (file) => loadSample({ ...entry, file }),
        entry.machineProfile,
      )
      const { samples: x, fs } = await loadSample(entry)
      const analysis = await client.analyze(x, fs, entry.machineProfile)
      if (!aliveRef.current) return
      app.setCurrentMachine(entry.machineProfile, 'sample', entry.simulated)
      app.setAnalysis(analysis as unknown as Analysis, baseline)
      navigate('#/diagnosis')
    } catch {
      if (aliveRef.current) {
        setError('That sample would not wake up. Try another one.')
        setBusy(false)
      }
    }
  }

  function openMachine(id: string) {
    const m = app.machines.find((s) => s.profile.id === id)
    if (m) app.setCurrentMachine(m.profile, 'own')
    navigate(`#/listen/${encodeURIComponent(id)}`)
  }

  return (
    <main className="seance">
      <SpiritLine
        text={notFound ? NOT_FOUND_LINE : HOME_LINE}
        technicalLabel={notFound ? 'Page not found' : 'Choose a machine or a sample'}
        engineerMode={app.engineerMode}
      />
      <StepStrip current={1} />
      {!app.storageOk && (
        <p role="status" className="banner">
          Saving is unavailable in this browser. You can still listen and diagnose.
        </p>
      )}
      <PrimaryButton onClick={() => navigate('#/machine/new')} disabled={busy}>
        Listen to a machine
      </PrimaryButton>

      {app.machines.length > 0 && (
        <section className="panel" aria-labelledby="saved-heading">
          <h2 id="saved-heading">Your machines</h2>
          <ul className="list">
            {app.machines.map((m) => (
              <li key={m.profile.id}>
                <SecondaryButton onClick={() => openMachine(m.profile.id)} disabled={busy}>
                  {m.profile.name}
                </SecondaryButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel" aria-labelledby="samples-heading">
        <h2 id="samples-heading">No machine nearby? Try a sample</h2>
        {samplesFailed && (
          <p role="status">The samples are hiding right now. You can still listen to a machine.</p>
        )}
        {samples && (
          <ul className="list">
            {samples.map((s) => (
              <li key={s.file}>
                <span className={`tag ${s.simulated ? 'tag-simulated' : 'tag-real'}`}>{s.simulated ? 'Simulated' : 'Real recording'}</span>
                <SecondaryButton onClick={() => void runSample(s)} disabled={busy}>
                  {s.title}
                </SecondaryButton>
              </li>
            ))}
          </ul>
        )}
        {busy && <p role="status">Shh… let me think.</p>}
        {error && <p role="alert">{error}</p>}
      </section>

      <p className="privacy">Private by design: the audio never leaves your phone.</p>
    </main>
  )
}
