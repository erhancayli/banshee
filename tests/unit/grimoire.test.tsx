// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { parseGrimoirePage } from '../../src/grimoire/parse'
import GrimoirePage, { GrimoireSections } from '../../src/pages/GrimoirePage'

describe('Grimoire rendering', () => {
  it('a body containing a script tag creates no script element', () => {
    const raw = '---\nid: x\nname: X\n---\n## What\n<script>alert(1)</script>\n'
    const page = parseGrimoirePage(raw, 'x.md')
    const { container } = render(<GrimoireSections sections={page.sections} body={page.body} />)
    expect(container.querySelector('script')).toBeNull()
    expect(container.textContent).toContain('<script>alert(1)</script>')
  })

  it('malformed frontmatter does not crash and still shows the body', () => {
    const raw = '---\nthis is: [not: valid\n  : :\n---\nJust a body <b>text</b>\n'
    const page = parseGrimoirePage(raw, 'broken.md')
    expect(page.frontmatterOk).toBe(false)
    const { container } = render(<GrimoireSections sections={page.sections} body={page.body} />)
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toContain('Just a body <b>text</b>')
  })

  it('renders the list page without crashing', () => {
    render(<GrimoirePage />)
    expect(screen.getByText('The Grimoire')).toBeTruthy()
  })
})
