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
/**
 * Longer lines stay plain, the others of their block have their colors.
 * Some grammars take a time that grows with the square of the line, and the
 * time limit below does not stop them (Markdown: seconds on 20,000 characters).
 */
const maxLineLength = 1_000
/**
 * Shiki stops coloring a line after this time (ms) and says nothing about
 * it: the rest of the line has no colors. Without it, a long line would hold
 * the page longer.
 */
const lineTimeLimit = 500
/** Time (ms) a block may take, all its tries together, before it is left as it is. */
const blockTimeBudget = 2_000
/** Time (ms) spent on the blocks that the limit may have cut, by key. */
const timeSpent = new BoundedCache(2_000_000, 500)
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

/** Whether the time limit may have cut this block, and it is worth another try. */
function canTryAgain(key: string): boolean {
  const spent = Number(timeSpent.get(key) ?? 0)
  return spent > 0 && spent < blockTimeBudget
}

/**
 * Whether some of these blocks may lack colors because the device was busy:
 * `highlightBlocks` tries them again, a few times at most.
 */
export function hasCutHighlights(blocks: readonly { code: string; lang: string }[]): boolean {
  return blocks.some(({ code, lang }) => canTryAgain(keyOf(code, lang)))
}

/** Remembers how long a block took: below the limit, none of its lines can have been cut. */
function recordTime(key: string, elapsed: number): void {
  if (elapsed > lineTimeLimit) timeSpent.set(key, String(Number(timeSpent.get(key) ?? 0) + elapsed))
  else if (timeSpent.has(key)) timeSpent.set(key, '0')
}

async function highlightOne(
  instance: HighlighterCore,
  code: string,
  lang: string,
  grammar: LanguageInput
): Promise<void> {
  if (!instance.getLoadedLanguages().includes(lang)) await instance.loadLanguage(grammar)
  const key = keyOf(code, lang)
  // The clock Shiki reads for its limit.
  const start = Date.now()
  const lines = instance.codeToTokensBase(withoutFinalNewline(code), {
    lang,
    theme: codeTheme,
    tokenizeMaxLineLength: maxLineLength,
    tokenizeTimeLimit: lineTimeLimit,
  })
  recordTime(key, Date.now() - start)
  const tokens = lines.map((line) =>
    line.map(({ content, color, fontStyle }) => ({ content, role: codeRole(color), fontStyle }))
  )
  cache.set(key, tokensToHtml(tokens))
}

/**
 * Highlights the blocks not in the cache yet, and again those the time limit
 * may have cut (`hasCutHighlights`). Returns whether anything new
 * was highlighted (the preview then renders again). Unknown languages stay
 * plain.
 */
export async function highlightBlocks(blocks: readonly { code: string; lang: string }[]): Promise<boolean> {
  const grammars = await bundledGrammars()
  const missing = blocks.filter(({ code, lang }) => {
    const key = keyOf(code, lang)
    return code.length <= maxCodeLength && grammars.has(lang) && (!cache.has(key) || canTryAgain(key))
  })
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
