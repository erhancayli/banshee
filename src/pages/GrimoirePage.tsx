import { useMemo } from 'react'
import { loadPages } from '../grimoire/loadPages'
import type { GrimoireSection } from '../grimoire/parse'

/** Renders text as a literal text node; markup is never interpreted. */
export function LiteralText({ text }: { text: string }) {
  return <div className="grimoire-text" style={{ whiteSpace: 'pre-wrap' }}>{text}</div>
}

export function GrimoireSections({ sections, body }: { sections: GrimoireSection[]; body: string }) {
  if (sections.length === 0) return <LiteralText text={body.trim()} />
  return (
    <>
      {sections.map((s, i) => (
        <section key={`${s.heading}-${i}`}>
          <h3>{s.heading}</h3>
          <LiteralText text={s.text} />
        </section>
      ))}
    </>
  )
}

export interface GrimoirePageProps {
  /** page id from the route (`#/grimoire/:id`); omitted for the list */
  pageId?: string
}

export default function GrimoirePage({ pageId }: GrimoirePageProps) {
  const pages = useMemo(() => loadPages(), [])
  const page = pageId ? pages.find((p) => p.id === pageId) : undefined

  if (pageId && page) {
    return (
      <main className="grimoire">
        <p><a href="#/grimoire">← All pages</a></p>
        <h2>{page.title}</h2>
        {page.family && <p className="grimoire-family">Family: {page.family}</p>}
        <GrimoireSections sections={page.sections} body={page.body} />
      </main>
    )
  }

  return (
    <main className="grimoire">
      <h2>The Grimoire</h2>
      {pageId && <p role="status">No page called “{pageId}” in the Grimoire. Pick one below.</p>}
      <ul className="grimoire-list">
        {pages.map((p) => (
          <li key={p.id}>
            <a href={`#/grimoire/${encodeURIComponent(p.id)}`}>{p.title}</a>
          </li>
        ))}
      </ul>
    </main>
  )
}
