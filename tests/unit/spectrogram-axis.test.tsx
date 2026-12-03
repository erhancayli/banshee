// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Spectrogram } from '../../src/components/Spectrogram'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('spectrogram axis', () => {
  it('has no 20 kHz label (it overlapped 10 kHz at 390 px)', () => {
    const ctx = new Proxy({}, { get: () => () => undefined, set: () => true })
    vi.stubGlobal('requestAnimationFrame', () => 0)
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    HTMLCanvasElement.prototype.getContext = (() => ctx) as unknown as HTMLCanvasElement['getContext']
    const { container } = render(<Spectrogram analyser={null} active={false} />)
    const labels = container.querySelector('[aria-hidden="true"]')?.textContent ?? ''
    expect(labels).toContain('10 kHz')
    expect(labels).not.toContain('20 kHz')
  })
})
