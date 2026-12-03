import { parseGrimoirePage, type GrimoirePageData } from './parse'

const modules = import.meta.glob('/grimoire/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export function loadPages(): GrimoirePageData[] {
  const pages: GrimoirePageData[] = []
  for (const [path, raw] of Object.entries(modules)) {
    const fileName = path.split('/').pop() ?? path
    if (fileName === '_TEMPLATE.md') continue
    pages.push(parseGrimoirePage(raw, fileName))
  }
  return pages.sort((a, b) => a.title.localeCompare(b.title))
}
