import type { KatexOptions } from 'katex'
import { escapeHtml } from '@/helpers/code_html'
import { loadWithRetry } from '@/helpers/load_with_retry'

/**
 * KaTeX math of the preview and the export (SPEC §8.3), loaded on demand:
 * KaTeX is the largest piece of the preview (~450 kB), so it lives in its
 * own chunk (precached for offline use, SPEC §7) instead of the notes
 * screen's. The parser only finds the math (`@mdit/plugin-tex`, as the
 * KaTeX plugin did), so headings and links parse the same without it;
 * whatever renders math awaits `loadMath` first (the preview component,
 * the HTML export).
 */
type Katex = typeof import('katex').default

let katex: Katex | null = null
let loading: Promise<void> | null = null

/** Loads KaTeX once; resolves when math can be rendered. A failure is not kept: the next call asks again. */
export function loadMath(): Promise<void> {
  loading ??= loadWithRetry(() => import('katex')).then(
    (module) => {
      katex = module.default
    },
    (error: unknown) => {
      loading = null
      throw error
    }
  )
  return loading
}

/** Same options as the former `@mdit/plugin-katex` setup of the preview. */
function mathOptions(displayMode: boolean, macros: Record<string, string>): KatexOptions {
  return { displayMode, macros, throwOnError: false, strict: 'ignore', output: 'htmlAndMathml' }
}

/**
 * HTML of a formula. `macros` lives for one render (`\gdef` in one formula
 * serves the next ones of the same note). Before KaTeX is loaded, the
 * source is shown as code: never reached by the preview or the export,
 * which load it first.
 */
export function renderMath(content: string, displayMode: boolean, macros: Record<string, string>): string {
  if (!katex) return `<code class="math-pending">${escapeHtml(content)}</code>`
  const html = katex.renderToString(content, mathOptions(displayMode, macros))
  return displayMode ? `<p class='katex-block'>${html}</p>\n` : html
}
