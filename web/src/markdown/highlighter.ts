import type { HighlighterGeneric } from 'shiki'
import { BoundedCache } from '@/helpers/bounded_cache'
import { fromDualTheme, tokensToHtml } from '@/helpers/code_html'

/**
 * Syntax highlighting of the preview's code blocks with Shiki (SPEC §8.3).
 * Shiki and each language grammar load on demand; results are cached so a
 * re-render while typing shows highlighted code at once.
 */
/** Both themes at once: the dark colors switch in through `--shiki-dark`. */
const themes = { light: 'github-light', dark: 'github-dark' } as const
/** About 4 MB of highlighted HTML at most. */
const cache = new BoundedCache(2_000_000, 500)
/** Longer blocks stay plain: highlighting them on every pause would lag. */
const maxCodeLength = 20_000
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the bundle's language and theme keys are not needed here.
type AnyHighlighter = HighlighterGeneric<any, any>
let highlighter: Promise<AnyHighlighter> | null = null
let knownLanguages: Promise<Set<string>> | null = null

const keyOf = (code: string, lang: string) => `${lang}\u0000${code}`

async function loadHighlighter(): Promise<AnyHighlighter> {
  const [{ createHighlighter }, { createJavaScriptRegexEngine }] = await Promise.all([
    import('shiki'),
    import('shiki/engine/javascript'),
  ])
  return createHighlighter({
    themes: Object.values(themes),
    langs: [],
    engine: createJavaScriptRegexEngine(),
  })
}

/** Names and aliases of every language Shiki can highlight. */
export function supportedLanguages(): Promise<Set<string>> {
  knownLanguages ??= import('shiki').then(
    ({ bundledLanguages, bundledLanguagesAlias }) =>
      new Set([...Object.keys(bundledLanguages), ...Object.keys(bundledLanguagesAlias)])
  )
  return knownLanguages
}

/** Highlighted HTML already computed for this code, or `null`. */
export function cachedHighlight(code: string, lang: string): string | null {
  return cache.get(keyOf(code, lang)) ?? null
}

async function highlightOne(instance: AnyHighlighter, code: string, lang: string): Promise<void> {
  if (!instance.getLoadedLanguages().includes(lang)) await instance.loadLanguage(lang)
  const lines = instance.codeToTokensWithThemes(code, { lang, themes })
  cache.set(keyOf(code, lang), tokensToHtml(lines.map((tokens) => tokens.map(fromDualTheme))))
}

/**
 * Highlights the blocks not in the cache yet. Returns whether anything new
 * was highlighted (the preview then renders again). Unknown languages stay
 * plain.
 */
export async function highlightBlocks(blocks: readonly { code: string; lang: string }[]): Promise<boolean> {
  const languages = await supportedLanguages()
  const missing = blocks.filter(
    ({ code, lang }) => code.length <= maxCodeLength && languages.has(lang) && !cache.has(keyOf(code, lang))
  )
  if (missing.length === 0) return false
  highlighter ??= loadHighlighter()
  const instance = await highlighter
  // One after the other: blocks of the same language share its grammar load.
  for (const { code, lang } of missing) await highlightOne(instance, code, lang)
  return true
}
