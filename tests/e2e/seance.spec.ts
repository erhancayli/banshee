import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

interface SampleEntry {
  file: string
  title: string
}

const samples = JSON.parse(readFileSync('public/samples/samples.json', 'utf8')) as SampleEntry[]

function titleOf(file: string): string {
  const entry = samples.find((s) => s.file === file)
  if (!entry) throw new Error(`samples.json has no entry for ${file}`)
  return entry.title
}

async function goHome(page: Page): Promise<void> {
  await page.getByRole('button', { name: /Menu/ }).click()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No machine nearby? Try a sample' })).toBeVisible()
}

test('seance: samples, Grimoire and Ghost Lab run without console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))

  await page.goto('/')

  // Outer race sample -> Wailing, bearing-outer-race first
  await page.getByRole('button', { name: titleOf('outer-race.wav'), exact: true }).click()
  await expect(page.locator('[data-health="Wailing"]')).toBeVisible({ timeout: 60_000 })
  const cards = page.locator('article[data-fault-id]')
  await expect(cards.first()).toHaveAttribute('data-fault-id', 'bearing-outer-race')

  // Imbalanced sample -> an imbalance finding
  await goHome(page)
  await page.getByRole('button', { name: titleOf('imbalanced.wav'), exact: true }).click()
  await expect(page.locator('article[data-fault-id="imbalance"]').first()).toBeVisible({ timeout: 60_000 })

  // Grimoire from the Menu
  await page.getByRole('button', { name: /Menu/ }).click()
  await page.getByRole('link', { name: 'Grimoire', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The Grimoire' })).toBeVisible()

  // Ghost Lab from the Menu
  await page.getByRole('button', { name: /Menu/ }).click()
  await page.getByRole('link', { name: 'Ghost Lab', exact: true }).click()
  await expect(page).toHaveURL(/#\/ghost-lab/)

  expect(errors, `console errors:\n${errors.join('\n')}`).toEqual([])
})

