/**
 * Search query syntax (SPEC §8.5), shared by the app's local search and the
 * MCP search tool: plain words, "quoted phrases", `-` to exclude, and the
 * qualifiers `book:`, `tag:`, `status:`, `title:` and `body:` (a qualifier's
 * value may be quoted: `book:"Side projects"`).
 */
export const searchQualifiers = ['book', 'tag', 'status', 'title', 'body'] as const
export type SearchQualifier = (typeof searchQualifiers)[number]

/** Where a text term is looked for. */
export type SearchTextField = 'any' | 'title' | 'body'

/** Qualifiers that filter on a note's metadata rather than its text. */
export type SearchFilterKind = Exclude<SearchQualifier, 'title' | 'body'>

export interface SearchTerm {
  field: SearchTextField
  text: string
  /** Quoted: the exact sequence of characters, not separate words. */
  phrase: boolean
  negated: boolean
  /**
   * Last term, still being typed (no space or closing quote after it):
   * a client may match it as a prefix.
   */
  partial: boolean
}

export interface SearchFilter {
  kind: SearchFilterKind
  value: string
  negated: boolean
}

export interface SearchQuery {
  terms: SearchTerm[]
  filters: SearchFilter[]
}

interface Token {
  negated: boolean
  qualifier: SearchQualifier | null
  value: string
  quoted: boolean
  /** Ends the input without a trailing space or closing quote. */
  open: boolean
}

/** `-`? then `name:`? then a "quoted value" (closing quote optional) or a bare one. */
const tokenPattern = /(-?)(?:([\p{L}_]+):)?(?:"([^"]*)("?)|(\S*))/gu

function asQualifier(name: string | undefined): SearchQualifier | null {
  const lower = name?.toLowerCase()
  return searchQualifiers.find((qualifier) => qualifier === lower) ?? null
}

function toToken(match: RegExpExecArray, input: string): Token {
  const [raw, minus, name, quoted, closing, bare] = match
  const qualifier = asQualifier(name)
  const atEnd = match.index + raw.length === input.length
  const isQuoted = quoted !== undefined
  // An unknown `name:` (a URL, a time) is part of the searched text.
  const prefix = name !== undefined && qualifier === null ? `${name}:` : ''
  return {
    negated: minus === '-',
    qualifier,
    value: isQuoted ? `${prefix}${quoted}` : `${prefix}${bare ?? ''}`,
    quoted: isQuoted,
    open: atEnd && (!isQuoted || closing === ''),
  }
}

function tokenize(input: string): Token[] {
  return [...input.matchAll(tokenPattern)]
    .filter((match) => match[0] !== '')
    .map((match) => toToken(match, input))
    .filter((token) => token.value.trim() !== '')
}

function isTextField(qualifier: SearchQualifier | null): qualifier is 'title' | 'body' | null {
  return qualifier === null || qualifier === 'title' || qualifier === 'body'
}

function toTerm(token: Token): SearchTerm {
  return {
    field: token.qualifier === null ? 'any' : (token.qualifier as SearchTextField),
    text: token.quoted ? token.value.trim().replace(/\s+/g, ' ') : token.value,
    phrase: token.quoted,
    negated: token.negated,
    partial: token.open,
  }
}

/**
 * Parses what the user typed. Never fails: incomplete input (`tag:`, a lone
 * `-`, an unclosed quote) gives the terms that can already be read.
 */
export function parseSearchQuery(input: string): SearchQuery {
  const tokens = tokenize(input)
  return {
    terms: tokens.filter((token) => isTextField(token.qualifier)).map(toTerm),
    filters: tokens.flatMap((token) =>
      isTextField(token.qualifier)
        ? []
        : [
            {
              kind: token.qualifier,
              value: token.value.trim(),
              negated: token.negated,
            },
          ]
    ),
  }
}

/** Whether a parsed query asks for nothing (every note matches). */
export function isBlankSearch(query: SearchQuery): boolean {
  return query.terms.length === 0 && query.filters.length === 0
}
