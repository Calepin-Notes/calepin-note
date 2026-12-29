import type { HighlighterCore, LanguageInput } from 'shiki/core'
import { BoundedCache } from '@/helpers/bounded_cache'
import { tokensToHtml, withoutFinalNewline } from '@/helpers/code_html'
import { codeRole, codeTheme } from './code_theme'

/**
 * Syntax highlighting of the preview's code blocks with Shiki (SPEC §8.3).
 * Shiki and each language grammar load on demand; results are cached so a
 * re-render while typing shows highlighted code at once.
 */
/** About 4 MB of highlighted HTML at most. */
const cache = new BoundedCache(2_000_000, 500)
/** Longer blocks stay plain: highlighting them on every pause would lag. */
const maxCodeLength = 20_000
let highlighter: Promise<HighlighterCore> | null = null
let languages: Promise<Map<string, LanguageInput>> | null = null

const keyOf = (code: string, lang: string) => `${lang}\u0000${code}`

/** The core only: the themes bundled with `shiki` would all go into the service worker's precache. */
async function loadHighlighter(): Promise<HighlighterCore> {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
  ])
  return createHighlighterCore({
    themes: [codeTheme],
    langs: [],
    engine: createJavaScriptRegexEngine(),
  })
}

/** Every grammar of Shiki, by name and by alias, each loaded on demand. */
function bundledGrammars(): Promise<Map<string, LanguageInput>> {
  languages ??= import('shiki/langs').then(
    ({ bundledLanguages }) => new Map(Object.entries(bundledLanguages))
  )
  return languages
}

/** Names and aliases of every language Shiki can highlight. */
export async function supportedLanguages(): Promise<Set<string>> {
  return new Set((await bundledGrammars()).keys())
}

/** Highlighted HTML already computed for this code, or `null`. */
export function cachedHighlight(code: string, lang: string): string | null {
  return cache.get(keyOf(code, lang)) ?? null
}

async function highlightOne(
  instance: HighlighterCore,
  code: string,
  lang: string,
  grammar: LanguageInput
): Promise<void> {
  if (!instance.getLoadedLanguages().includes(lang)) await instance.loadLanguage(grammar)
  const lines = instance.codeToTokensBase(withoutFinalNewline(code), { lang, theme: codeTheme })
  const tokens = lines.map((line) =>
    line.map(({ content, color, fontStyle }) => ({ content, role: codeRole(color), fontStyle }))
  )
  cache.set(keyOf(code, lang), tokensToHtml(tokens))
}

/**
 * Highlights the blocks not in the cache yet. Returns whether anything new
 * was highlighted (the preview then renders again). Unknown languages stay
 * plain.
 */
export async function highlightBlocks(blocks: readonly { code: string; lang: string }[]): Promise<boolean> {
  const grammars = await bundledGrammars()
  const missing = blocks.filter(
    ({ code, lang }) => code.length <= maxCodeLength && grammars.has(lang) && !cache.has(keyOf(code, lang))
  )
  if (missing.length === 0) return false
  highlighter ??= loadHighlighter()
  const instance = await highlighter
  // One after the other: blocks of the same language share its grammar load.
  for (const { code, lang } of missing) {
    const grammar = grammars.get(lang)
    if (grammar) await highlightOne(instance, code, lang, grammar)
  }
  return true
}
