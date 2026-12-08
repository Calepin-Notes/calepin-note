import { colors, fontStacks } from '@calepin/shared'
import { sanitizeSvg } from './sanitize'

/**
 * Mermaid diagrams (SPEC §8.3). Mermaid loads on first use, runs with its
 * strict security level, and its SVG is sanitized before it reaches the
 * page. Rendered diagrams are cached by source.
 */
type Mermaid = (typeof import('mermaid'))['default']

const maxEntries = 100
const cache = new Map<string, string>()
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

export function cachedDiagram(source: string): string | null {
  return cache.get(source) ?? null
}

/** SVG markup of a diagram; throws when the source is not valid Mermaid. */
export async function renderDiagram(source: string): Promise<string> {
  const cached = cache.get(source)
  if (cached) return cached
  mermaid ??= loadMermaid()
  const instance = await mermaid
  counter += 1
  const { svg } = await instance.render(`diagram-${counter}`, source)
  const safe = sanitizeSvg(svg)
  cache.set(source, safe)
  if (cache.size > maxEntries) cache.delete(cache.keys().next().value as string)
  return safe
}
