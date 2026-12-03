// @vitest-environment jsdom
/**
 * Property 9: Grimoire renders markup as literal text.
 * **Validates: Requirements 14.4, 14.8**
 */
import { createElement } from 'react'
import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { render, cleanup } from '@testing-library/react'
import { parseGrimoirePage } from '../../src/grimoire/parse'
import { GrimoireSections } from '../../src/pages/GrimoirePage'

const RUNS = Number(process.env.PROPERTY_RUNS ?? 25)

const markup = fc.constantFrom(
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<b>bold</b>',
  '<a href="javascript:alert(1)">x</a>',
  '<iframe src="about:blank"></iframe>',
  '&lt;i&gt;',
  '<div class="x">',
)
const piece = fc.oneof(markup, fc.string({ maxLength: 20 }).filter((s) => !s.includes('\n')))
const line = fc.array(piece, { maxLength: 4 }).map((p) => p.join(' '))
const bodyArb = fc.array(line, { maxLength: 8 }).map((l) => l.join('\n'))

describe('Property 9: Grimoire renders markup as literal text', () => {
  it('creates no elements from markup and shows the text verbatim', () => {
    fc.assert(
      fc.property(bodyArb, bodyArb, (heading, body) => {
        const h = heading.replace(/\s+/g, ' ').trim() || 'Heading'
        const raw = `---\nid: x\nname: X\n---\n## ${h}\n${body}\n`
        const page = parseGrimoirePage(raw, 'x.md')
        const { container } = render(createElement(GrimoireSections, { sections: page.sections, body: page.body }))
        try {
          expect(container.querySelector('script,img,iframe,b,i,a')).toBeNull()
          const texts = Array.from(container.querySelectorAll('.grimoire-text')).map((e) => e.textContent)
          expect(texts).toEqual(page.sections.map((s) => s.text))
          const heads = Array.from(container.querySelectorAll('h3')).map((e) => e.textContent)
          expect(heads).toEqual(page.sections.map((s) => s.heading))
        } finally {
          cleanup()
        }
      }),
      { numRuns: RUNS, seed: 42 },
    )
  })
})
