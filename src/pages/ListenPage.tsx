import { useEffect, useMemo, useRef, useState } from 'react'
import { PrimaryButton, SecondaryButton } from '../components/PrimaryButton'
import { Spectrogram } from '../components/Spectrogram'
import { SpiritLine } from '../components/SpiritLine'
import { StepStrip } from '../components/StepStrip'
import { useAppState } from '../app/AppState'
import { navigate } from '../app/router'
import { loadAudioFile } from '../audio/loader'
import { RECORD_SECONDS, startRecording } from '../audio/recorder'
import type { RecorderHandle } from '../audio/recorder'
import { SILENT_MIC_MESSAGE, isSilentSamples } from '../audio/silence-guard'
import { getMachine } from '../storage/machines'
import { AnalysisClient } from '../workers/client'
import type { Analysis, MachineProfile } from '../types'

export interface ListenPageProps {
  machineId: string
}

type Phase = 'idle' | 'starting' | 'recording' | 'thinking' | 'denied' | 'silent' | 'badfile' | 'failed'

const LISTEN_LINE = "Hold me against the machine. I'm listening…"
const THINK_LINE = 'Shh… let me think.'
const DENIED_LINE = "I can't hear without ears. Allow the microphone, or try a sample."
const BAD_FILE_LINE = 'That file is gibberish to me. WAV, M4A and MP3 are supported.'
const FAILED_LINE = 'The analysis failed. The spirits got tangled. Please try again.'

export default function ListenPage({ machineId }: ListenPageProps) {
  const app = useAppState()
  const machine: MachineProfile | undefined = useMemo(
    () =>
      app.currentMachine?.id === machineId ? app.currentMachine : getMachine(machineId)?.profile,
    [app.currentMachine, machineId],
  )
  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null)

  const handleRef = useRef<RecorderHandle | null>(null)
  const clientRef = useRef<AnalysisClient | null>(null)
  const requestRef = useRef<number | null>(null)
  const aliveRef = useRef(true)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
      handleRef.current?.cleanup()
      handleRef.current = null
      const client = clientRef.current
      if (client) {
        if (requestRef.current !== null) client.discard(requestRef.current)
        client.dispose()
      }
      clientRef.current = null
      requestRef.current = null
    }
  }, [])

  async function analyze(samples: Float32Array, fs: number) {
    if (!machine || !aliveRef.current) return
    setPhase('thinking')
    const client = (clientRef.current ??= new AnalysisClient())
    const h = client.start(samples, fs, machine)
    requestRef.current = h.id
    try {
      const a = await h.promise
      if (!aliveRef.current) return
      requestRef.current = null
      app.setCurrentMachine(machine, 'own')
      app.setAnalysis(a as unknown as Analysis)
      navigate('#/diagnosis')
    } catch {
      if (aliveRef.current) {
        requestRef.current = null
        setPhase('failed')
      }
    }
  }

  // Called directly from the tap: startRecording creates and resumes the AudioContext before its first await.
  function onRecordTap() {
    if (phase === 'recording') {
      handleRef.current?.stop()
      return
    }
    if (phase !== 'idle' || !machine) return
    setPhase('starting')
    setElapsed(0)
    startRecording(
      (s) => {
        if (aliveRef.current) setElapsed(s)
      },
      (r) => {
        if (!aliveRef.current) return
        setAnalyser(null)
        if (isSilentSamples(r.samples)) {
          setPhase('silent')
          return
        }
        void analyze(r.samples, r.fs)
      },
    ).then(
      (h) => {
        if (!aliveRef.current) {
          h.cleanup()
          return
        }
        handleRef.current = h
        setAnalyser(h.analyser ?? null)
        setPhase((p) => (p === 'starting' ? 'recording' : p))
      },
      () => {
        if (aliveRef.current) setPhase('denied')
      },
    )
  }

  async function onFile(file: File | undefined) {
    if (!file || !machine) return
    setPhase('thinking')
    const loaded = await loadAudioFile(file)
    if (!aliveRef.current) return
    if ('error' in loaded) {
      setPhase('badfile')
      return
    }
    await analyze(loaded.samples, loaded.fs)
  }

  function tryAgain() {
    handleRef.current?.cleanup()
    handleRef.current = null
    setAnalyser(null)
    setElapsed(0)
    setPhase('idle')
  }

  const upload = (
    <>
      <input
        ref={fileRef}
        type="file"
        accept="audio/*,.wav"
        hidden
        data-testid="file-input"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          void onFile(f)
        }}
      />
      <SecondaryButton onClick={() => fileRef.current?.click()} disabled={phase === 'thinking'}>
        Upload a recording
      </SecondaryButton>
    </>
  )

  if (!machine) {
    return (
      <main className="listen">
        <SpiritLine text="I don't know that machine. Let's pick one." engineerMode={app.engineerMode} />
        <PrimaryButton onClick={() => navigate('#/')}>Back to start</PrimaryButton>
      </main>
    )
  }

  if (phase === 'denied') {
    return (
      <main className="listen">
        <SpiritLine text={DENIED_LINE} technicalLabel="Microphone unavailable" engineerMode={app.engineerMode} />
        <StepStrip current={2} />
        <p role="alert">{DENIED_LINE}</p>
        {upload}
        <SecondaryButton onClick={() => navigate('#/')}>Try a sample</SecondaryButton>
        <SecondaryButton onClick={tryAgain}>Try again</SecondaryButton>
      </main>
    )
  }

  if (phase === 'silent') {
    return (
      <main className="listen">
        <SpiritLine text={SILENT_MIC_MESSAGE} technicalLabel="Microphone delivered only silence" engineerMode={app.engineerMode} />
        <StepStrip current={2} />
        <p role="alert">{SILENT_MIC_MESSAGE}</p>
        {upload}
        <PrimaryButton onClick={tryAgain}>Try again</PrimaryButton>
      </main>
    )
  }
  if (phase === 'badfile' || phase === 'failed') {
    const msg = phase === 'badfile' ? BAD_FILE_LINE : FAILED_LINE
    return (
      <main className="listen">
        <SpiritLine
          text={msg}
          technicalLabel={phase === 'badfile' ? 'File could not be decoded' : 'Analysis failed'}
          engineerMode={app.engineerMode}
        />
        <StepStrip current={2} />
        <p role="alert">{msg}</p>
        <PrimaryButton onClick={tryAgain}>Try again</PrimaryButton>
      </main>
    )
  }

  const recording = phase === 'recording'
  const thinking = phase === 'thinking'
  const shown = Math.min(RECORD_SECONDS, Math.floor(elapsed))

  return (
    <main className="listen">
      <SpiritLine
        text={thinking ? THINK_LINE : LISTEN_LINE}
        technicalLabel={thinking ? 'Analyzing…' : 'Recording 10 s'}
        engineerMode={app.engineerMode}
      />
      <StepStrip current={2} />
      <section className="panel" aria-label="Placement tips">
        <ul className="list">
          <li>Hold the phone flat against the machine housing.</li>
          <li>Keep it out of the fan's airflow.</li>
          <li>Let the machine run at a steady speed for a minute first.</li>
        </ul>
      </section>
      <Spectrogram analyser={analyser} active={recording} />
      <div>
        <progress
          max={RECORD_SECONDS}
          value={Math.min(RECORD_SECONDS, elapsed)}
          aria-label="Recording progress"
          style={{ width: '100%' }}
        />
        <p role="status">
          {thinking ? THINK_LINE : `${shown} / ${RECORD_SECONDS} s`}
        </p>
      </div>
      <PrimaryButton onClick={onRecordTap} disabled={thinking || phase === 'starting'}>
        {recording ? 'Stop' : phase === 'starting' ? 'Waking the microphone…' : 'Record 10 seconds'}
      </PrimaryButton>
      {upload}
    </main>
  )
}
