// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { EvidenceChart } from '../../src/components/EvidenceChart'
import { Spectrogram } from '../../src/components/Spectrogram'
import { FindingCard } from '../../src/components/FindingCard'
import { StepStrip } from '../../src/components/StepStrip'
import { HealthBadge } from '../../src/components/HealthBadge'
import { AppStateProvider, useAppState } from '../../src/app/AppState'
import SeancePage from '../../src/pages/SeancePage'
import DiagnosisPage from '../../src/pages/DiagnosisPage'
import type { Analysis, Finding, MachineProfile, Spectrum } from '../../src/types'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function spectrum(): Spectrum {
  const n = 512
  const f = new Float64Array(n)
  const S = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    f[i] = i * 4
    S[i] = 0.001 + (i === 25 ? 0.5 : 0)
  }
  return { f, S, df: 4 }
}

const finding: Finding = {
  faultId: 'imbalance',
  name: 'Imbalance',
  family: 'shaft',
  score: 12,
  threshold: 6,
  confidence: 0.6,
  severity: 'watch',
  evidence: [{ label: '1×', freqHz: 25, promDb: 20 }],
  explanation: 'The rotor is heavier on one side.',
  action: 'Balance the rotor.',
}

const machine: MachineProfile = { id: 'm1', name: 'Test fan', type: 'fan', rpmNominal: 1500, lineHz: 50 }

function analysis(): Analysis {
  return {
    fs: 48000,
    raw: spectrum(),
    env: { ...spectrum(), band: [2000, 5000], kurtosis: 3 },
    speedHz: 25,
    speedConfidence: 'high',
    quality: { durationS: 10, clipped: false, rmsDbfs: -30 },
    features: { speedHz: 25, orders: [{ k: 1, levelDb: -20, promDb: 15 }], recordedAt: '2026-01-01T00:00:00Z' },
  }
}

function primaryButtons(c: HTMLElement) {
  return c.querySelectorAll('button.btn-primary')
}

function Seeded({ children }: { children: ReactNode }) {
  const app = useAppState()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    app.setCurrentMachine(machine, 'sample')
    app.setAnalysis(analysis())
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return ready ? <>{children}</> : null
}

describe('shared components', () => {
  it('EvidenceChart renders an svg with a marker label list', () => {
    const { container } = render(
      <EvidenceChart spectrum={spectrum()} freqRangeHz={[20, 2000]} markers={[{ label: '1×', freqHz: 25, accent: 'alarm' }]} />,
    )
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toContain('1×')
  })

  it('Spectrogram renders a canvas with a stubbed 2d context', () => {
    const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
    vi.stubGlobal('requestAnimationFrame', () => 0)
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
    const { container } = render(<Spectrogram analyser={null} active={false} />)
    expect(container.querySelector('canvas')).not.toBeNull()
  })

  it('FindingCard shows name, confidence, action link and fault id', () => {
    const { container } = render(<FindingCard finding={finding} />)
    expect(container.querySelector('[data-fault-id="imbalance"]')).not.toBeNull()
    expect(container.textContent).toContain('Imbalance')
    expect(container.textContent).toContain('60%')
    expect(container.querySelector('a[href="#/grimoire/imbalance"]')).not.toBeNull()
  })

  it('StepStrip marks the current step', () => {
    const { container } = render(<StepStrip current={2} />)
    expect(container.querySelectorAll('li')).toHaveLength(3)
    expect(container.querySelector('[aria-current="step"]')?.textContent).toContain('listen')
  })

  it('HealthBadge shows the state as text', () => {
    for (const h of ['Silent', 'Whispering', 'Wailing'] as const) {
      const { container, unmount } = render(<HealthBadge health={h} />)
      expect(container.textContent).toContain(h)
      unmount()
    }
  })
})

describe('pages', () => {
  it('Seance page renders exactly one primary button', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }))
    const { container } = render(
      <AppStateProvider>
        <SeancePage />
      </AppStateProvider>,
    )
    await waitFor(() => expect(container.querySelector('h2')).not.toBeNull())
    expect(primaryButtons(container)).toHaveLength(1)
  })

  it('Diagnosis page renders exactly one primary button', async () => {
    const { container } = render(
      <AppStateProvider>
        <Seeded>
          <DiagnosisPage />
        </Seeded>
      </AppStateProvider>,
    )
    await waitFor(() => expect(container.querySelector('h1')?.textContent).toContain('Banshee speaks'))
    expect(primaryButtons(container)).toHaveLength(1)
  })
})
