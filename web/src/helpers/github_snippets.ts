import {
  extractGithubSnippet,
  githubSnippetKey,
  type GithubPermalink,
  type GithubSnippetLines,
} from '@calepin/shared'
import type { GithubSnippetRow } from '@/db/database'

/**
 * GitHub code snippets of the preview (SPEC §8.3): pure rules of the local
 * cache and of how a snippet is shown. The parsing of the link itself lives
 * in `@calepin/shared`.
 */

/** Why the code of a link could not be shown. */
export type GithubSnippetFailure = 'not_found' | 'too_large' | 'binary' | 'network' | 'offline'

/** What the preview knows about the code behind a link. */
export type GithubSnippetState =
  | { status: 'pending' }
  | { status: 'loaded'; snippet: GithubSnippetLines }
  | { status: 'failed'; reason: GithubSnippetFailure }

/** A snippet with very long lines (minified file) is refused beyond this many characters. */
export const maxGithubSnippetLength = 100_000
/** A branch or tag may have moved: its snippet is fetched again after this long. */
export const githubSnippetMaxAgeMs = 24 * 60 * 60 * 1000
/** A failed or refreshed link is not tried again before this long (or the network coming back). */
export const githubSnippetRetryMs = 5 * 60 * 1000
/** The last use of a cached snippet is written at most this often: a render must not write each time. */
export const githubSnippetUseMs = 60 * 60 * 1000

const commitSha = /^[0-9a-f]{40}$/i

/** A full commit SHA never changes content; a branch or a tag may. */
export function isImmutableGithubRef(ref: string): boolean {
  return commitSha.test(ref)
}

/** Whether a cached snippet should be fetched again (never for a commit SHA). */
export function isGithubSnippetStale(ref: string, fetchedAt: string, now: number): boolean {
  if (isImmutableGithubRef(ref)) return false
  const fetched = Date.parse(fetchedAt)
  return Number.isNaN(fetched) || now - fetched > githubSnippetMaxAgeMs
}

/** Whether the last use written for a cached snippet is old enough to be written again. */
export function isGithubSnippetUseOld(usedAt: string, now: number): boolean {
  const used = Date.parse(usedAt)
  return Number.isNaN(used) || now - used > githubSnippetUseMs
}

/** What the session remembers of a link: its state and when the network was last asked. */
export interface GithubSnippetMemo {
  state: Exclude<GithubSnippetState, { status: 'pending' }>
  /** `fetched_at` of the cached row, for a loaded snippet. */
  fetchedAt: string | null
  /** `used_at` of the cached row, for a loaded snippet. */
  usedAt: string | null
  attemptedAt: number
}

/**
 * Whether a link needs (another) look at the cache or the network: never
 * seen, failed a while ago, or loaded from a branch or tag long ago.
 */
export function githubSnippetNeedsLoad(
  memo: GithubSnippetMemo | undefined,
  ref: string,
  now: number
): boolean {
  if (!memo) return true
  if (now - memo.attemptedAt <= githubSnippetRetryMs) return false
  if (memo.state.status === 'failed') return true
  return isGithubSnippetStale(ref, memo.fetchedAt ?? '', now)
}

/** Like Git, takes a file holding a NUL character for a binary one: it has no lines to show. */
function isBinary(content: string): boolean {
  return content.includes('\0')
}

/** The lines of a link cut out of its file, or why they cannot be shown. */
export function githubSnippetFromFile(
  content: string,
  link: Pick<GithubPermalink, 'startLine' | 'endLine'>
): GithubSnippetLines | GithubSnippetFailure {
  if (isBinary(content)) return 'binary'
  const snippet = extractGithubSnippet(content, link)
  if (!snippet) return 'not_found'
  return snippet.code.length > maxGithubSnippetLength ? 'too_large' : snippet
}

/** The row of a snippet just fetched, which counts as a use. */
export function toGithubSnippetRow(
  link: GithubPermalink,
  snippet: GithubSnippetLines,
  fetchedAt: string
): GithubSnippetRow {
  return {
    key: githubSnippetKey(link),
    code: snippet.code,
    start_line: snippet.startLine,
    end_line: snippet.endLine,
    truncated: snippet.truncated,
    fetched_at: fetchedAt,
    used_at: fetchedAt,
  }
}

export function fromGithubSnippetRow(row: GithubSnippetRow): GithubSnippetLines {
  return { code: row.code, startLine: row.start_line, endLine: row.end_line, truncated: row.truncated }
}

/** Range as GitHub writes it: `L10-L20`, or `L10` for one line. */
export function githubSnippetRange(range: Pick<GithubSnippetLines, 'startLine' | 'endLine'>): string {
  return range.endLine > range.startLine ? `L${range.startLine}-L${range.endLine}` : `L${range.startLine}`
}

/** Extensions and file names that are not a Shiki language name or alias themselves. */
const languageByName: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  h: 'c',
  hpp: 'cpp',
  hh: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  htm: 'html',
  pl: 'perl',
  ex: 'elixir',
  exs: 'elixir',
  txt: '',
}

/**
 * Language of a file for the highlighter, from its extension (most are
 * names or aliases Shiki knows: `ts`, `py`, `rb`, `yml`…). An unknown one is
 * left plain by the highlighter, like an unknown fence language.
 */
export function githubSnippetLanguage(fileName: string): string {
  const name = fileName.toLowerCase()
  const dot = name.lastIndexOf('.')
  const extension = dot > 0 ? name.slice(dot + 1) : name
  const known = languageByName[extension]
  if (known !== undefined) return known
  return dot > 0 && /^[a-z0-9+#-]+$/.test(extension) ? extension : ''
}
