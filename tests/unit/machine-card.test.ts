import { describe, expect, it } from 'vitest'
import { BEARING_CHOICES, emptyForm, formFromProfile, validateMachineCard } from '../../src/pages/machineCardValidation'
import type { MachineCardForm } from '../../src/pages/machineCardValidation'

function form(over: Partial<MachineCardForm> = {}): MachineCardForm {
  return { ...emptyForm(), name: 'Pump 1', ...over }
}
const custom = (over: Partial<MachineCardForm>) =>
  form({ bearingChoice: 'custom', n: '9', dMm: '7.94', DMm: '39.04', phiDeg: '0', ...over })

describe('machine card validation', () => {
  it('accepts a valid card', () => {
    expect(validateMachineCard(form(), 'id').valid).toBe(true)
  })
  it('rpm range is 60 to 20000', () => {
    for (const rpm of ['59', '20001', '', 'abc']) expect(validateMachineCard(form({ rpm }), 'i').errors.rpm).toBeDefined()
    for (const rpm of ['60', '20000']) expect(validateMachineCard(form({ rpm }), 'i').valid).toBe(true)
  })
  it('rejects an empty name', () => {
    expect(validateMachineCard(form({ name: '   ' }), 'i').errors.name).toBeDefined()
  })
  it('custom bearing rules', () => {
    expect(validateMachineCard(custom({ n: '2' }), 'i').errors.bearing).toBeDefined()
    expect(validateMachineCard(custom({ dMm: '0' }), 'i').errors.bearing).toBeDefined()
    expect(validateMachineCard(custom({ DMm: '-1' }), 'i').errors.bearing).toBeDefined()
    expect(validateMachineCard(custom({ dMm: '40' }), 'i').errors.bearing).toBeDefined()
    expect(validateMachineCard(custom({ dMm: '39.04' }), 'i').errors.bearing).toBeDefined()
    const ok = validateMachineCard(custom({}), 'i')
    expect(ok.valid).toBe(true)
    expect(ok.profile?.bearing?.n).toBe(9)
  })
  it("\"I don't know\" yields no bearing field", () => {
    const r = validateMachineCard(form({ bearingChoice: 'unknown' }), 'i')
    expect(r.valid).toBe(true)
    expect(r.profile && 'bearing' in r.profile).toBe(false)
  })
})

describe('bearing choices', () => {
  it('offers exactly three choices', () => {
    expect(BEARING_CHOICES.map((c) => c.label)).toEqual([
      "I don't know",
      '6205 (CWRU test-rig geometry)',
      'Custom geometry…',
    ])
  })
  it('loads a saved former 6204 geometry as custom with its values', () => {
    const f = formFromProfile({
      id: 'm',
      name: 'Old pump',
      type: 'pump',
      rpmNominal: 1450,
      lineHz: 50,
      bearing: { n: 8, dMm: 7.94, DMm: 33.5, phiDeg: 0, label: '6204' },
    })
    expect(f.bearingChoice).toBe('custom')
    expect([f.n, f.dMm, f.DMm, f.phiDeg]).toEqual(['8', '7.94', '33.5', '0'])
    expect(validateMachineCard(f, 'm').profile?.bearing).toMatchObject({ n: 8, dMm: 7.94, DMm: 33.5, phiDeg: 0 })
  })
  it('maps the exact 6205 geometry to the 6205 choice', () => {
    const f = formFromProfile({
      id: 'm', name: 'x', type: 'motor', rpmNominal: 1450, lineHz: 50,
      bearing: { n: 9, dMm: 7.94, DMm: 39.04, phiDeg: 0, label: '6205 (CWRU test-rig geometry)' },
    })
    expect(f.bearingChoice).toBe('6205')
  })
})
