export interface SpiritProps {
  wailing?: boolean
}

export function Spirit({ wailing = false }: SpiritProps) {
  const glow = wailing ? 'var(--red)' : 'var(--mint)'
  return (
    <svg
      className={`spirit ${wailing ? 'spirit-wailing' : 'spirit-idle'}`}
      viewBox="0 0 64 64"
      role="img"
      aria-label={wailing ? 'The Banshee spirit, wailing' : 'The Banshee spirit'}
    >
      <path
        d="M32 6 C18 6 12 18 12 30 C12 40 10 48 4 56 C12 54 16 52 20 56 C24 60 28 56 32 60 C36 56 40 60 44 56 C48 52 52 54 60 56 C54 48 52 40 52 30 C52 18 46 6 32 6 Z"
        fill={glow}
        fillOpacity="0.85"
      />
      <ellipse cx="24" cy="28" rx="4" ry="6" fill="#0b1016" />
      <ellipse cx="40" cy="28" rx="4" ry="6" fill="#0b1016" />
      <ellipse cx="32" cy="42" rx="3" ry={wailing ? 6 : 2} fill="#0b1016" />
    </svg>
  )
}
