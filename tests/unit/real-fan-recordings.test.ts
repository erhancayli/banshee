import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseWav } from '../../src/audio/wav'
import { analyze } from '../../src/dsp/analyze'
import { diagnose } from '../../src/detectors/diagnose'
import type { MachineProfile } from '../../src/types'

interface SampleEntry {
  file: string
  machineProfile: MachineProfile
}

const manifest = JSON.parse(readFileSync('public/samples/samples.json', 'utf8')) as SampleEntry[]
const profile = manifest.find((s) => s.file === 'fan-paper-flag.wav')!.machineProfile

function load(file: string) {
  const bytes = readFileSync(`public/samples/${file}`)
  const wav = parseWav(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  if ('error' in wav) throw new Error(wav.error)
  return analyze(wav.samples, wav.fs, profile)
}

describe('real laptop-cooler fan recordings (engineer validation)', () => {
  const healthy = load('fan-healthy.wav')
  const flagged = load('fan-paper-flag.wav')

  it('uses the laptop-cooler fan profile from samples.json', () => {
    expect(profile.id).toBe('laptop-cooler')
    expect(profile.rpmNominal).toBe(1430)
  })

  it('healthy recording alone gives no rotor-blade-defect finding', () => {
    const d = diagnose(healthy, profile, undefined, { isSample: true })
    expect(d.findings.map((f) => f.faultId)).not.toContain('rotor-blade-defect')
  })

  it('paper-flag recording with the healthy baseline gives rotor-blade-defect first', () => {
    const d = diagnose(flagged, profile, healthy.features, { isSample: true })
    expect(d.findings.length).toBeGreaterThan(0)
    expect(d.findings[0].faultId).toBe('rotor-blade-defect')
  })
})
