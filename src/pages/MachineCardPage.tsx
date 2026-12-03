import { useMemo, useState } from 'react'
import { PrimaryButton, SecondaryButton } from '../components/PrimaryButton'
import { SpiritLine } from '../components/SpiritLine'
import { StepStrip } from '../components/StepStrip'
import { useAppState } from '../app/AppState'
import { navigate } from '../app/router'
import { deleteMachine, getMachine, saveMachine } from '../storage/machines'
import {
  BEARING_CHOICES,
  MACHINE_TYPES,
  emptyForm,
  formFromProfile,
  validateMachineCard,
} from './machineCardValidation'
import type { BearingChoice, MachineCardForm, MachineType } from './machineCardValidation'

export interface MachineCardPageProps {
  /** Present when editing a saved machine; absent for a new one. */
  machineId?: string
}

function newId(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  return `m-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`
}

export default function MachineCardPage({ machineId }: MachineCardPageProps) {
  const app = useAppState()
  const existing = useMemo(() => (machineId ? getMachine(machineId) : undefined), [machineId])
  const [id] = useState(() => existing?.profile.id ?? newId())
  const [form, setForm] = useState<MachineCardForm>(() =>
    existing ? formFromProfile(existing.profile) : emptyForm(),
  )
  const [touched, setTouched] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)

  const result = validateMachineCard(form, id)
  const missing = machineId !== undefined && !existing

  function set<K extends keyof MachineCardForm>(key: K, value: MachineCardForm[K]) {
    setTouched(true)
    setForm((f) => ({ ...f, [key]: value }))
  }

  function save() {
    if (!result.valid || !result.profile) return
    const ok = saveMachine(result.profile)
    app.refreshMachines()
    app.setCurrentMachine(result.profile, 'own')
    // Even if storage is blocked, the machine stays in memory so the user can still listen.
    setSaveFailed(!ok)
    navigate(`#/listen/${encodeURIComponent(result.profile.id)}`)
  }

  function remove() {
    deleteMachine(id)
    app.refreshMachines()
    if (app.currentMachine?.id === id) app.setCurrentMachine(null)
    navigate('#/')
  }

  if (missing) {
    return (
      <main className="seance">
        <SpiritLine
          text="I can't find that machine. Perhaps it moved on."
          technicalLabel="Machine not found"
          engineerMode={app.engineerMode}
        />
        <PrimaryButton onClick={() => navigate('#/machine/new')}>Add a machine</PrimaryButton>
      </main>
    )
  }

  const err = (msg: string | undefined) =>
    touched && msg ? (
      <p role="alert" className="field-error">
        {msg}
      </p>
    ) : null

  return (
    <main className="seance machine-card">
      <SpiritLine
        text={existing ? 'Tell me what changed about this machine.' : 'Tell me about the machine, so I know what to listen for.'}
        technicalLabel={existing ? 'Edit machine' : 'New machine'}
        engineerMode={app.engineerMode}
      />
      <StepStrip current={1} />

      <form
        className="panel"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label className="field">
          <span>Name</span>
          <input
            type="text"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            aria-invalid={touched && !!result.errors.name}
            autoComplete="off"
          />
        </label>
        {err(result.errors.name)}

        <label className="field">
          <span>Type</span>
          <select value={form.type} onChange={(e) => set('type', e.target.value as MachineType)}>
            {MACHINE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Nameplate speed (rpm)</span>
          <input
            type="text"
            inputMode="decimal"
            value={form.rpm}
            onChange={(e) => set('rpm', e.target.value)}
            aria-invalid={touched && !!result.errors.rpm}
          />
        </label>
        {err(result.errors.rpm)}

        <label className="field">
          <span>Grid frequency</span>
          <select value={form.lineHz} onChange={(e) => set('lineHz', e.target.value === '60' ? 60 : 50)}>
            <option value={50}>50 Hz</option>
            <option value={60}>60 Hz</option>
          </select>
        </label>

        {form.type === 'fan' && (
          <label className="field">
            <span>Blade count (optional)</span>
            <input
              type="text"
              inputMode="numeric"
              value={form.blades}
              onChange={(e) => set('blades', e.target.value)}
              aria-invalid={touched && !!result.errors.blades}
            />
          </label>
        )}
        {err(result.errors.blades)}

        <label className="field">
          <span>Bearing</span>
          <select value={form.bearingChoice} onChange={(e) => set('bearingChoice', e.target.value as BearingChoice)}>
            {BEARING_CHOICES.map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        </label>

        {form.bearingChoice === 'custom' && (
          <div className="custom-bearing">
            <label className="field">
              <span>Ball count n</span>
              <input type="text" inputMode="numeric" value={form.n} onChange={(e) => set('n', e.target.value)} />
            </label>
            <label className="field">
              <span>Ball diameter d (mm)</span>
              <input type="text" inputMode="decimal" value={form.dMm} onChange={(e) => set('dMm', e.target.value)} />
            </label>
            <label className="field">
              <span>Pitch diameter D (mm)</span>
              <input type="text" inputMode="decimal" value={form.DMm} onChange={(e) => set('DMm', e.target.value)} />
            </label>
            <label className="field">
              <span>Contact angle (degrees)</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.phiDeg}
                onChange={(e) => set('phiDeg', e.target.value)}
              />
            </label>
            {err(result.errors.bearing)}
          </div>
        )}

        {!app.storageOk && (
          <p role="status" className="banner">
            Saving is unavailable in this browser. You can still listen and diagnose.
          </p>
        )}
        {saveFailed && (
          <p role="status" className="banner">
            I could not save this machine, but we can still listen.
          </p>
        )}

        <PrimaryButton type="submit" disabled={!result.valid}>
          Save and listen
        </PrimaryButton>
      </form>

      {existing && (
        <section className="panel" aria-labelledby="delete-heading">
          <h2 id="delete-heading">Delete this machine</h2>
          {!confirmDelete ? (
            <SecondaryButton onClick={() => setConfirmDelete(true)}>Delete machine</SecondaryButton>
          ) : (
            <div role="alertdialog" aria-label="Confirm deletion">
              <p>This also removes its healthy fingerprint. Delete {existing.profile.name}?</p>
              <SecondaryButton onClick={remove}>Yes, delete it</SecondaryButton>
              <SecondaryButton onClick={() => setConfirmDelete(false)}>Keep it</SecondaryButton>
            </div>
          )}
        </section>
      )}
    </main>
  )
}
