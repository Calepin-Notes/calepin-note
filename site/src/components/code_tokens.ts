/** Languages of the snippets shown on the site. */
export type CodeLanguage = 'shell' | 'json' | 'markdown'

export type CodeTokenKind = 'plain' | 'string' | 'key' | 'option' | 'placeholder'

export interface CodeToken {
  text: string
  kind: CodeTokenKind
}

/** What the reader replaces with their own value: the token secret of the examples. */
const placeholder = /(cpn_…)/

const patterns: Record<CodeLanguage, { pattern: RegExp; kindOf: (text: string) => CodeTokenKind }> = {
  shell: {
    pattern: /("[^"]*"|'[^']*'|(?<=\s)--?[A-Za-z][\w-]*)/,
    kindOf: (text) => (text.startsWith('-') ? 'option' : 'string'),
  },
  json: {
    pattern: /("[^"]*")/,
    kindOf: () => 'string',
  },
  markdown: {
    pattern: /(^#+ .*$|`[^`]*`)/,
    kindOf: (text) => (text.startsWith('#') ? 'key' : 'string'),
  },
}

/**
 * Colors one line of code. The texts put end to end always give the line back:
 * the copy button reads them from the page.
 */
export function codeTokens(line: string, language: CodeLanguage): CodeToken[] {
  const { pattern, kindOf } = patterns[language]
  // `split` with one capture group: the matches are at the odd indexes.
  const parts = line.split(pattern)
  return parts
    .flatMap((text, index): CodeToken[] => {
      const isKey = language === 'json' && parts[index + 1]?.startsWith(':')
      const kind = index % 2 === 0 ? 'plain' : isKey ? 'key' : kindOf(text)
      return text.split(placeholder).map((piece, at) => ({ text: piece, kind: at % 2 === 1 ? 'placeholder' : kind }))
    })
    .filter((token) => token.text !== '')
}

/**
 * The tokens of a line grouped by word, the spaces between them as groups of
 * their own: a word of several colors (`"cpn_…"`) stays in one piece when the
 * line wraps.
 */
export function codeWords(line: string, language: CodeLanguage): CodeToken[][] {
  const words: CodeToken[][] = []
  let previousIsSpace: boolean | undefined
  for (const { text, kind } of codeTokens(line, language)) {
    for (const piece of text.split(/(\s+)/).filter(Boolean)) {
      const isSpace = piece.trim() === ''
      if (isSpace !== previousIsSpace) words.push([])
      words.at(-1)?.push({ text: piece, kind })
      previousIsSpace = isSpace
    }
  }
  return words
}
