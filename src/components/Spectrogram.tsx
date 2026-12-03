import { useEffect, useRef } from 'react'
import { ANALYSER_FFT_SIZE, ANALYSER_SMOOTHING } from '../audio/recorder'

export const SPEC_FFT_SIZE = ANALYSER_FFT_SIZE
export const SPEC_SMOOTHING = ANALYSER_SMOOTHING
export const SPEC_F_MIN = 20
export const SPEC_F_MAX = 20000
/** Dynamic range shown below the reference (dB). */
export const SPEC_RANGE_DB = 60
/** Half-life of the loudest-bin reference (s): loud bursts fade out of the normalization slowly. */
export const SPEC_REF_HALF_LIFE_S = 4
/** Lowest reference allowed, so silence does not get amplified into full-brightness noise. */
export const SPEC_REF_FLOOR = 1e-6

function clamp01(v: number): number {
  return v > 1 ? 1 : v > 0 ? v : 0 // NaN falls through to 0
}

/**
 * Pure brightness mapping: linear magnitude relative to the reference, on a dB scale spanning
 * `rangeDb` below the reference. Always returns a value in [0, 1]; invalid input returns 0.
 */
export function brightness(magnitude: number, reference: number, rangeDb = SPEC_RANGE_DB): number {
  if (!Number.isFinite(magnitude) || magnitude <= 0) return 0
  if (!Number.isFinite(reference) || reference <= 0) return magnitude > 0 ? 1 : 0
  const range = Number.isFinite(rangeDb) && rangeDb > 0 ? rangeDb : SPEC_RANGE_DB
  const db = 20 * Math.log10(magnitude / reference)
  return clamp01(1 + db / range)
}

/**
 * Next reference: the previous reference decayed by its half-life over `dtS` seconds, raised to the
 * loudest bin of the new frame if that is louder. Never below SPEC_REF_FLOOR.
 */
export function updateReference(
  prev: number,
  frameMax: number,
  dtS: number,
  halfLifeS = SPEC_REF_HALF_LIFE_S,
): number {
  const p = Number.isFinite(prev) && prev > 0 ? prev : 0
  const dt = Number.isFinite(dtS) && dtS > 0 ? dtS : 0
  const hl = Number.isFinite(halfLifeS) && halfLifeS > 0 ? halfLifeS : SPEC_REF_HALF_LIFE_S
  const decayed = p * Math.pow(0.5, dt / hl)
  const m = Number.isFinite(frameMax) && frameMax > 0 ? frameMax : 0
  return Math.max(decayed, m, SPEC_REF_FLOOR)
}

/** Analyser dB value to linear magnitude (−Infinity and NaN become 0). */
export function dbToMagnitude(db: number): number {
  return Number.isFinite(db) ? Math.pow(10, db / 20) : 0
}

/**
 * For each of `width` pixel columns on a log axis from SPEC_F_MIN to SPEC_F_MAX, the inclusive
 * analyser bin range [lo, hi] it covers. Columns narrower than one bin reuse the nearest bin.
 */
export function columnBins(width: number, fs: number, fftSize = SPEC_FFT_SIZE): Int32Array {
  const w = Math.max(1, Math.floor(width))
  const out = new Int32Array(w * 2)
  const nBins = fftSize / 2
  const binHz = fs / fftSize
  const fMax = Math.min(SPEC_F_MAX, fs / 2)
  const lMin = Math.log10(SPEC_F_MIN)
  const lMax = Math.log10(Math.max(fMax, SPEC_F_MIN * 1.0001))
  const bin = (f: number) => Math.min(nBins - 1, Math.max(0, Math.round(f / binHz)))
  for (let x = 0; x < w; x++) {
    const f0 = Math.pow(10, lMin + ((lMax - lMin) * x) / w)
    const f1 = Math.pow(10, lMin + ((lMax - lMin) * (x + 1)) / w)
    const lo = bin(f0)
    out[2 * x] = lo
    out[2 * x + 1] = Math.max(lo, bin(f1) - 1)
  }
  return out
}

// Palette (tokens.css): night background, mint glow, bone highlights.
const NIGHT = [0x0b, 0x10, 0x16]
const MINT = [0x6f, 0xe3, 0xc8]
const BONE = [0xec, 0xe6, 0xd8]

/** Brightness in [0, 1] to an RGB colour: night → mint (up to 0.75) → bone. */
export function mistColor(b: number): [number, number, number] {
  const t = clamp01(b)
  const mix = (a: number[], c: number[], u: number) =>
    [0, 1, 2].map((i) => Math.round(a[i] + (c[i] - a[i]) * u)) as [number, number, number]
  return t < 0.75 ? mix(NIGHT, MINT, t / 0.75) : mix(MINT, BONE, (t - 0.75) / 0.25)
}

export interface SpectrogramProps {
  /** Analyser tapped on the microphone source; null when not recording. */
  analyser: AnalyserNode | null
  /** Whether frames should be drawn (recording in progress). */
  active: boolean
  heightPx?: number
  widthPx?: number
}

const ROW_PX = 2

function prefersReducedMotion(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function Spectrogram({ analyser, active, heightPx = 220, widthPx = 360 }: SpectrogramProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Clear to night whenever the size changes.
  useEffect(() => {
    const g = canvasRef.current?.getContext('2d')
    if (!g) return
    g.fillStyle = `rgb(${NIGHT.join(',')})`
    g.fillRect(0, 0, widthPx, heightPx)
  }, [widthPx, heightPx])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!analyser || !active || !canvas) return
    const g = canvas.getContext('2d')
    if (!g) return
    if (analyser.fftSize !== SPEC_FFT_SIZE) analyser.fftSize = SPEC_FFT_SIZE
    if (analyser.smoothingTimeConstant !== SPEC_SMOOTHING) analyser.smoothingTimeConstant = SPEC_SMOOTHING

    const reduced = prefersReducedMotion()
    const fs = analyser.context.sampleRate
    const cols = columnBins(widthPx, fs, analyser.fftSize)
    const db = new Float32Array(analyser.frequencyBinCount)
    const row = g.createImageData(widthPx, ROW_PX)
    let ref = SPEC_REF_FLOOR
    let last = performance.now()
    let raf = 0

    const frame = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      analyser.getFloatFrequencyData(db)

      let frameMax = 0
      for (let i = 0; i < db.length; i++) {
        const m = dbToMagnitude(db[i])
        if (m > frameMax) frameMax = m
      }
      ref = updateReference(ref, frameMax, dt)

      // Decorative drift: the new row sways a little sideways like mist (off under reduced motion).
      const sway = reduced ? 0 : Math.round(Math.sin(now / 900) * 1.5)
      for (let x = 0; x < widthPx; x++) {
        const sx = Math.min(widthPx - 1, Math.max(0, x - sway))
        let m = 0
        for (let k = cols[2 * sx]; k <= cols[2 * sx + 1]; k++) {
          const v = dbToMagnitude(db[k])
          if (v > m) m = v
        }
        const [r, gg, b] = mistColor(brightness(m, ref))
        for (let y = 0; y < ROW_PX; y++) {
          const o = (y * widthPx + x) * 4
          row.data[o] = r
          row.data[o + 1] = gg
          row.data[o + 2] = b
          row.data[o + 3] = 255
        }
      }

      // Scroll up and add the new frame at the bottom, so the mist rises.
      g.drawImage(canvas, 0, -ROW_PX)
      g.putImageData(row, 0, heightPx - ROW_PX)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [analyser, active, widthPx, heightPx])

  const ticks = [100, 1000, 10000]
  const lMin = Math.log10(SPEC_F_MIN)
  const lMax = Math.log10(SPEC_F_MAX)
  return (
    <figure className="spectrogram" style={{ margin: 0 }}>
      <canvas
        ref={canvasRef}
        width={widthPx}
        height={heightPx}
        role="img"
        aria-label="Live spectrogram: sound rising as mist, frequency from 20 Hz to 20 kHz on a log scale"
        style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12 }}
      />
      <div
        aria-hidden="true"
        style={{ position: 'relative', height: 16, fontSize: 11, color: 'var(--bone)', opacity: 0.8 }}
      >
        <span style={{ position: 'absolute', left: 0 }}>20 Hz</span>
        {ticks.map((t) => (
          <span
            key={t}
            style={{
              position: 'absolute',
              left: `${((Math.log10(t) - lMin) / (lMax - lMin)) * 100}%`,
              transform: 'translateX(-50%)',
            }}
          >
            {t >= 1000 ? `${t / 1000} kHz` : `${t} Hz`}
          </span>
        ))}
        <span style={{ position: 'absolute', right: 0 }}>20 kHz</span>
      </div>
    </figure>
  )
}
