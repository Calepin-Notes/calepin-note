import { fontStacks, isDarkTheme, themePalettes, type ThemeName } from '@calepin/shared'
import type { MermaidConfig } from 'mermaid'
import { BoundedCache } from '@/helpers/bounded_cache'
import { createSerialQueue } from '@/helpers/serial_queue'
import { sanitizeSvg } from './sanitize'

/**
 * Mermaid diagrams (SPEC §8.3). Mermaid loads on first use, runs with its
 * strict security level, and its SVG is sanitized before it reaches the
 * page. Rendered diagrams are cached by theme and source: Mermaid draws
 * its colors into the SVG, so each theme has its own drawing. Mermaid's
 * configuration is global: drawings run one at a time, each initialized
 * with its own theme, so that two themes drawn at once never mix.
 */
type Mermaid = (typeof import('mermaid'))['default']

/** Rendered SVG by theme and source, with the id Mermaid drew it under (first line). */
const cache = new BoundedCache(4_000_000, 100)
let mermaid: Promise<Mermaid> | null = null
/** Theme Mermaid was last initialized with. */
let initializedTheme: ThemeName | null = null
/** Initialization and drawing of one diagram, never interleaved with another. */
const exclusively = createSerialQueue()
let counter = 0

const keyOf = (source: string, theme: ThemeName) => `${theme}\u0000${source}`

/** Mermaid's settings for a theme, its colors taken from the theme's tokens. */
export function mermaidConfig(theme: ThemeName): MermaidConfig {
  const palette = themePalettes[theme]
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    // Plain SVG text labels: the sanitizer removes HTML labels (foreignObject).
    htmlLabels: false,
    fontFamily: fontStacks.body,
    themeVariables: {
      darkMode: isDarkTheme(theme),
      background: palette.page,
      primaryColor: palette['surface-muted'],
      primaryBorderColor: palette['ink-soft'],
      primaryTextColor: palette.ink,
      textColor: palette.ink,
      lineColor: palette['ink-soft'],
      secondaryColor: palette.mint,
      tertiaryColor: palette.lavender,
    },
  }
}

async function mermaidFor(theme: ThemeName): Promise<Mermaid> {
  mermaid ??= import('mermaid').then((module) => module.default)
  const instance = await mermaid
  if (initializedTheme !== theme) {
    instance.initialize(mermaidConfig(theme))
    initializedTheme = theme
  }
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

export function cachedDiagram(source: string, theme: ThemeName = 'light'): string | null {
  const entry = cache.get(keyOf(source, theme))
  return entry ? withFreshId(entry) : null
}

/**
 * SVG markup of a diagram in a theme (light by default: exports keep the
 * reference identity); throws when the source is not valid Mermaid.
 */
export async function renderDiagram(source: string, theme: ThemeName = 'light'): Promise<string> {
  const cached = cachedDiagram(source, theme)
  if (cached) return cached
  const id = nextId()
  const svg = await exclusively(async () => {
    const instance = await mermaidFor(theme)
    return (await instance.render(id, source)).svg
  })
  const safe = sanitizeSvg(svg)
  cache.set(keyOf(source, theme), `${id}\n${safe}`)
  return safe
}
