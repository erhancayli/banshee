import { useState } from 'react'
import { SecondaryButton } from './PrimaryButton'

export interface MenuProps {
  engineerMode: boolean
  onToggleEngineer: (next: boolean) => void
}

export function Menu({ engineerMode, onToggleEngineer }: MenuProps) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  return (
    <nav className="menu" aria-label="Menu">
      <SecondaryButton aria-expanded={open} aria-controls="menu-list" onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">☰</span> Menu
      </SecondaryButton>
      {open && (
        <div id="menu-list" className="menu-list">
          <a className="btn" href="#/" onClick={close}>Home</a>
          <a className="btn" href="#/grimoire" onClick={close}>Grimoire</a>
          <a className="btn" href="#/ghost-lab" onClick={close}>Ghost Lab</a>
          <SecondaryButton role="switch" aria-checked={engineerMode} onClick={() => onToggleEngineer(!engineerMode)}>
            Engineer mode: {engineerMode ? 'on' : 'off'}
          </SecondaryButton>
        </div>
      )}
    </nav>
  )
}
