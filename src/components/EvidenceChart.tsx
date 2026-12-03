import type { Spectrum } from '../types'

export type MarkerAccent = 'watch' | 'alarm' | 'neutral'
export interface Marker {
  label: string
  freqHz: number
  accent?: MarkerAccent
}

export interface EvidenceChartProps {
  spectrum: Spectrum
  freqRangeHz: [number, number]
  markers: Marker[]
  heightPx?: number
  widthPx?: number
  /** 'linear' allows a 0 Hz lower bound; default 'log'. */
  axis?: AxisScale
}

export type AxisScale = 'log' | 'linear'

export const DB_RANGE = 70
export const EPS = 1e-12

const ACCENT_COLOR: Record<MarkerAccent, string> = {
  watch: 'var(--amber)',
  alarm: 'var(--red)',
  neutral: 'var(--mint)',
}
const ACCENT_NAME: Record<MarkerAccent, string> = {
  watch: 'watch',
  alarm: 'alarm',
  neutral: 'info',
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

/** Amplitude in dB; zero, NaN, negative and infinite values become 20·log10(EPS). */
export function dbAt(value: number): number {
  const v = Number.isFinite(value) && value > EPS ? value : EPS
  return 20 * Math.log10(v)
}

/** Highest dB value among the bins whose frequency lies in the range (lower bound if none). */
export function topDbOf(spectrum: Spectrum, freqRangeHz: [number, number]): number {
  const [lo, hi] = freqRangeHz
  let top = -Infinity
  const n = Math.min(spectrum.f.length, spectrum.S.length)
  for (let i = 0; i < n; i++) {
    const f = spectrum.f[i]
    if (f >= lo && f <= hi) {
      const d = dbAt(spectrum.S[i])
      if (d > top) top = d
    }
  }
  return Number.isFinite(top) ? top : dbAt(0)
}

/** Log-frequency mapping to [0, widthPx]; out-of-range or invalid input is clamped. */
export function xFor(
  hz: number,
  freqRangeHz: [number, number],
  widthPx: number,
  axis: AxisScale = 'log',
): number {
  if (axis === 'linear') {
    const a = Number.isFinite(freqRangeHz[0]) ? freqRangeHz[0] : 0
    const b = Math.max(freqRangeHz[1], a + 1e-9)
    const v = Number.isFinite(hz) ? hz : a
    const u = (v - a) / (b - a)
    return clamp(Number.isFinite(u) ? u : 0, 0, 1) * widthPx
  }
  const lo = Math.max(freqRangeHz[0], EPS)
  const hi = Math.max(freqRangeHz[1], lo * (1 + 1e-9))
  const h = Number.isFinite(hz) && hz > 0 ? hz : lo
  const t = (Math.log10(h) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))
  return clamp(Number.isFinite(t) ? t : 0, 0, 1) * widthPx
}

/** dB mapping to [heightPx, 0] over the 70 dB window below topDb; invalid input maps to the bottom. */
export function yFor(db: number, topDb: number, heightPx: number): number {
  const d = Number.isFinite(db) ? clamp(db, topDb - DB_RANGE, topDb) : topDb - DB_RANGE
  return heightPx - ((d - (topDb - DB_RANGE)) / DB_RANGE) * heightPx
}

export interface PlotPoint {
  x: number
  y: number
}

/** All spectrum points inside the frequency range, in drawing coordinates. */
export function spectrumPoints(
  spectrum: Spectrum,
  freqRangeHz: [number, number],
  widthPx: number,
  heightPx: number,
  axis: AxisScale = 'log',
): PlotPoint[] {
  const [lo, hi] = freqRangeHz
  const top = topDbOf(spectrum, freqRangeHz)
  const pts: PlotPoint[] = []
  const n = Math.min(spectrum.f.length, spectrum.S.length)
  for (let i = 0; i < n; i++) {
    const f = spectrum.f[i]
    if (f >= lo && f <= hi && (axis === 'linear' ? f >= 0 : f > 0)) {
      pts.push({
        x: xFor(f, freqRangeHz, widthPx, axis),
        y: yFor(dbAt(spectrum.S[i]), top, heightPx),
      })
    }
  }
  return pts
}

/** Point on the curve at the strongest bin near a marker (±3 %), or at the window's bottom. */
export function markerPoint(
  spectrum: Spectrum,
  freqRangeHz: [number, number],
  marker: Marker,
  widthPx: number,
  heightPx: number,
  axis: AxisScale = 'log',
): PlotPoint {
  const top = topDbOf(spectrum, freqRangeHz)
  let best = -Infinity
  const n = Math.min(spectrum.f.length, spectrum.S.length)
  for (let i = 0; i < n; i++) {
    const f = spectrum.f[i]
    if (Math.abs(f - marker.freqHz) <= 0.03 * marker.freqHz) {
      const d = dbAt(spectrum.S[i])
      if (d > best) best = d
    }
  }
  return {
    x: xFor(marker.freqHz, freqRangeHz, widthPx, axis),
    y: yFor(Number.isFinite(best) ? best : top - DB_RANGE, top, heightPx),
  }
}

const PAD = { left: 8, right: 8, top: 22, bottom: 20 }

export function EvidenceChart({
  spectrum,
  freqRangeHz,
  markers,
  heightPx = 180,
  widthPx = 360,
  axis = 'log',
}: EvidenceChartProps) {
  const w = Math.max(widthPx - PAD.left - PAD.right, 1)
  const h = Math.max(heightPx - PAD.top - PAD.bottom, 1)
  const pts = spectrumPoints(spectrum, freqRangeHz, w, h, axis)
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')

  return (
    <figure className="evidence-chart" style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${widthPx} ${heightPx}`}
        width="100%"
        role="img"
        aria-label="Spectrum with marked fault frequencies"
        style={{ maxWidth: '100%', height: 'auto' }}
      >
        <g transform={`translate(${PAD.left} ${PAD.top})`}>
          <rect width={w} height={h} fill="none" stroke="var(--mint)" strokeOpacity={0.3} />
          {path && <path d={path} fill="none" stroke="var(--bone)" strokeWidth={1} />}
          {markers.map((m, i) => {
            const accent = m.accent ?? 'neutral'
            const color = ACCENT_COLOR[accent]
            const p = markerPoint(spectrum, freqRangeHz, m, w, h, axis)
            const anchor = p.x > w * 0.8 ? 'end' : p.x < w * 0.2 ? 'start' : 'middle'
            return (
              <g key={`${m.label}-${i}`} data-accent={accent}>
                <line x1={p.x} x2={p.x} y1={0} y2={h} stroke={color} strokeDasharray="3 3" />
                <circle cx={p.x} cy={p.y} r={4} fill={color} stroke="var(--night)" />
                <text
                  x={p.x}
                  y={-6 - (i % 2) * 0}
                  fill={color}
                  fontSize={11}
                  textAnchor={anchor}
                >
                  {m.label}
                </text>
              </g>
            )
          })}
          <text x={0} y={h + 14} fill="var(--bone)" fontSize={10}>
            {Math.round(freqRangeHz[0])} Hz
          </text>
          <text x={w} y={h + 14} fill="var(--bone)" fontSize={10} textAnchor="end">
            {Math.round(freqRangeHz[1])} Hz
          </text>
        </g>
      </svg>
      <ul className="visually-hidden">
        {markers.map((m, i) => (
          <li key={`${m.label}-${i}`}>
            {m.label}: {m.freqHz.toFixed(1)} Hz ({ACCENT_NAME[m.accent ?? 'neutral']})
          </li>
        ))}
      </ul>
    </figure>
  )
}
