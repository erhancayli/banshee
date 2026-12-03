export interface GrimoireSection {
  heading: string
  text: string
}

export interface GrimoirePageData {
  id: string
  title: string
  family: string
  /** false when the frontmatter was missing or malformed (body is still shown) */
  frontmatterOk: boolean
  sections: GrimoireSection[]
  /** page text without the frontmatter */
  body: string
}

function fallbackId(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName
  return base.replace(/\.md$/i, '')
}

/** Reads simple top-level `key: value` lines; throws on lines that cannot be read. */
function readTopLevel(front: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of front.split('\n')) {
    if (line.trim() === '' || /^\s*#/.test(line)) continue
    if (/^\s/.test(line)) continue // nested YAML content
    const m = /^([A-Za-z_][\w-]*):(.*)$/.exec(line)
    if (!m) throw new Error('malformed frontmatter line')
    let v = m[2].replace(/\s+#.*$/, '').trim()
    if (/^(".*"|'.*')$/.test(v)) v = v.slice(1, -1)
    out[m[1]] = v
  }
  return out
}

export function splitSections(body: string): GrimoireSection[] {
  const sections: GrimoireSection[] = []
  let current: { heading: string; lines: string[] } | null = null
  const flush = () => {
    if (current) sections.push({ heading: current.heading, text: current.lines.join('\n').trim() })
  }
  for (const line of body.split('\n')) {
    const h = /^##\s+(.*?)\s*$/.exec(line)
    if (h) {
      flush()
      current = { heading: h[1], lines: [] }
    } else if (current) {
      current.lines.push(line)
    }
  }
  flush()
  return sections
}

/**
 * Pure and total: never throws. Malformed or missing frontmatter yields
 * `frontmatterOk: false` and the body without the frontmatter block.
 */
export function parseGrimoirePage(raw: string, fileName: string): GrimoirePageData {
  const id0 = fallbackId(fileName)
  const fallback = (body: string): GrimoirePageData => ({
    id: id0,
    title: id0,
    family: '',
    frontmatterOk: false,
    sections: splitSections(body),
    body,
  })
  try {
    const text = String(raw ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    const m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text)
    if (!m) {
      // opening fence without a closing one: drop only the fence line
      const open = /^---[ \t]*\n/.exec(text)
      return fallback(open ? text.slice(open[0].length) : text)
    }
    const body = text.slice(m[0].length)
    let fields: Record<string, string>
    try {
      fields = readTopLevel(m[1])
    } catch {
      return fallback(body)
    }
    return {
      id: fields.id || id0,
      title: fields.name || fields.id || id0,
      family: fields.family ?? '',
      frontmatterOk: true,
      sections: splitSections(body),
      body,
    }
  } catch {
    return fallback('')
  }
}
