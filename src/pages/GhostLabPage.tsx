import { useEffect, useRef, useState } from 'react'
import { PrimaryButton } from '../components/PrimaryButton'
import { HealthBadge } from '../components/HealthBadge'
import { AnalysisClient } from '../workers/client'
import type { ThinnedAnalysis } from '../workers/thin'
import type { Analysis, MachineProfile } from '../types'
import { diagnose, type Diagnosis } from '../detectors/diagnose'
import { registry } from '../detectors/registry'
import {
  RPM_MAX,
  RPM_MIN,
  SNR_MAX,
  SNR_MIN,
  clamp,
  makeGhostSignal,
} from '../ghostlab/mapping'

export interface GhostResult {
  analysis: ThinnedAnalysis
  profile: MachineProfile
  diagnosis: Diagnosis
  /** Always true: Ghost Lab results are simulated, never savable as a fingerprint. */
  simulated: true
}

export interface GhostLabPageProps {
  /** Called with the diagnosed ghost (e.g. to open the Diagnosis screen). */
  onResult?: (r: GhostResult) => void
}

type Phase = 'idle' | 'playing' | 'thinking' | 'done' | 'error'

export default function GhostLabPage({ onResult }: GhostLabPageProps) {
  const [faultId, setFaultId] = useState(registry[0].detector.id)
  const [rpm, setRpm] = useState(1450)
  const [snrDb, setSnrDb] = useState(0)
  const [severity, setSeverity] = useState(0.5)
  const [phase, setPhase] = useState<Phase>('idle')
  const [result, setResult] = useState<GhostResult | null>(null)
  const ctxRef = useRef<AudioContext | null>(null)
  const clientRef = useRef<AnalysisClient | null>(null)
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      clientRef.current?.dispose()
      const ctx = ctxRef.current
      if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined)
    }
  }, [])

  const hasAmplitude = faultId === 'imbalance' || faultId === 'misalignment'

  function start() {
    // The AudioContext is created and resumed synchronously inside the tap.
    let ctx: AudioContext | null = null
    try {
      ctx = new AudioContext()
      void ctx.resume()
    } catch {
      ctx = null
    }
    const ghost = makeGhostSignal({ faultId, rpm, snrDb, severity })
    if (!ghost) {
      setPhase('error')
      return
    }
    setResult(null)
    setRpm(ghost.settings.rpm)
    setSnrDb(ghost.settings.snrDb)
    // analysis gets its own copy: the worker call transfers the buffer
    const forAnalysis = new Float32Array(ghost.samples)

    let playMs = 0
    if (ctx) {
      ctxRef.current = ctx
      const buf = ctx.createBuffer(1, ghost.samples.length, ghost.fs)
      buf.getChannelData(0).set(ghost.samples)
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.connect(ctx.destination)
      src.start()
      playMs = (ghost.samples.length / ghost.fs) * 1000
      src.onended = () => {
        if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined)
      }
    }
    setPhase('playing')

    clientRef.current ??= new AnalysisClient()
    const client = clientRef.current
    const run = client.analyze(forAnalysis, ghost.fs, ghost.profile)
    void Promise.all([
      run,
      new Promise<void>((r) => setTimeout(r, playMs)),
    ])
      .then(([a]) => {
        if (!aliveRef.current) return
        setPhase('thinking')
        const diagnosis = diagnose(a as unknown as Analysis, ghost.profile, undefined, {
          isSample: true,
        })
        const r: GhostResult = { analysis: a, profile: ghost.profile, diagnosis, simulated: true }
        setResult(r)
        setPhase('done')
        onResult?.(r)
      })
      .catch(() => {
        if (aliveRef.current) setPhase('error')
      })
  }

  const busy = phase === 'playing' || phase === 'thinking'

  return (
    <main className="ghost-lab">
      <h2>Ghost Lab</h2>
      <p className="tag-simulated">Simulated: these sounds are synthesized, not recorded.</p>

      <label>
        Fault
        <select value={faultId} onChange={(e) => setFaultId(e.target.value)} disabled={busy}>
          {registry.map((r) => (
            <option key={r.detector.id} value={r.detector.id}>
              {r.detector.id}
            </option>
          ))}
        </select>
      </label>
      <label>
        Speed: {rpm} rpm
        <input
          type="range"
          min={RPM_MIN}
          max={RPM_MAX}
          step={10}
          value={rpm}
          onChange={(e) => setRpm(clamp(Number(e.target.value), RPM_MIN, RPM_MAX))}
          disabled={busy}
        />
      </label>
      <label>
        SNR: {snrDb} dB
        <input
          type="range"
          min={SNR_MIN}
          max={SNR_MAX}
          step={1}
          value={snrDb}
          onChange={(e) => setSnrDb(clamp(Number(e.target.value), SNR_MIN, SNR_MAX))}
          disabled={busy}
        />
      </label>
      <label>
        Severity: {Math.round(severity * 100)} %
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={severity}
          onChange={(e) => setSeverity(clamp(Number(e.target.value), 0, 1))}
          disabled={busy || !hasAmplitude}
        />
      </label>
      {!hasAmplitude && (
        <p className="hint">This fault has no severity control. Lower the SNR to make it harder to hear.</p>
      )}

      <PrimaryButton onClick={start} disabled={busy}>
        {busy ? 'Summoning…' : 'Summon the ghost'}
      </PrimaryButton>

      <div role="status" aria-live="polite">
        {phase === 'playing' && <p>Listen… the ghost is playing.</p>}
        {phase === 'thinking' && <p>Shh… let me think.</p>}
        {phase === 'error' && <p>The ghost slipped away. Try again.</p>}
      </div>

      {result && (
        <section className="ghost-result">
          <p className="tag-simulated">Simulated</p>
          <HealthBadge health={result.diagnosis.health} />
          <ul>
            {result.diagnosis.findings.map((f) => (
              <li key={f.faultId} data-fault-id={f.faultId}>
                {f.name} ({Math.round(f.confidence * 100)} %)
              </li>
            ))}
          </ul>
          {result.diagnosis.findings.length === 0 && <p>No fault heard.</p>}
        </section>
      )}
    </main>
  )
}
