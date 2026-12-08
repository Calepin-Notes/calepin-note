import { colors, fontStacks } from '@calepin/shared'
import { BoundedCache } from '@/helpers/bounded_cache'
import { sanitizeSvg } from './sanitize'

/**
 * Mermaid diagrams (SPEC §8.3). Mermaid loads on first use, runs with its
 * strict security level, and its SVG is sanitized before it reaches the
 * page. Rendered diagrams are cached by source.
 */
type Mermaid = (typeof import('mermaid'))['default']

/** Rendered SVG by source, with the id Mermaid drew it under (first line). */
const cache = new BoundedCache(4_000_000, 100)
let mermaid: Promise<Mermaid> | null = null
let counter = 0

async function loadMermaid(): Promise<Mermaid> {
  const instance = (await import('mermaid')).default
  instance.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    // Plain SVG text labels: the sanitizer removes HTML labels (foreignObject).
    htmlLabels: false,
    fontFamily: fontStacks.body,
    themeVariables: {
      primaryColor: colors.butter,
      primaryBorderColor: colors['cocoa-soft'],
      primaryTextColor: colors.cocoa,
      lineColor: colors['cocoa-soft'],
      secondaryColor: colors.mint,
      tertiaryColor: colors.lavender,
    },
  })
  return instance
}

/** Ids that never prefix one another (`diagram-1-d` is not in `diagram-12-d`). */
function nextId(): string {
  counter += 1
  return `diagram-${counter}-d`
}

/** A cached diagram under a new id: two copies on a page must not share ids. */
function withFreshId(entry: string): string {
  const end = entry.indexOf('\n')
  return entry.slice(end + 1).replaceAll(entry.slice(0, end), nextId())
}

export function cachedDiagram(source: string): string | null {
  const entry = cache.get(source)
  return entry ? withFreshId(entry) : null
}

/** SVG markup of a diagram; throws when the source is not valid Mermaid. */
export async function renderDiagram(source: string): Promise<string> {
  const cached = cachedDiagram(source)
  if (cached) return cached
  mermaid ??= loadMermaid()
  const instance = await mermaid
  const id = nextId()
  const { svg } = await instance.render(id, source)
  const safe = sanitizeSvg(svg)
  cache.set(source, `${id}\n${safe}`)
  return safe
}
