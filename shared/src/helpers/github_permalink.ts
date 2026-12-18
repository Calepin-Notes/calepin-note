/**
 * GitHub code snippets (SPEC §8.3): a link to a line range of a file on
 * github.com is shown in the preview as the code itself. Pure helpers shared
 * by the preview, the snippet cache and the export.
 */

/** A link such as `https://github.com/owner/repo/blob/<ref>/<path>#L10-L20`. */
export interface GithubPermalink {
  owner: string
  repo: string
  /** Commit SHA, tag or branch name without a slash. */
  ref: string
  /** Path of the file inside the repository, decoded, without a leading slash. */
  path: string
  /** First line of the range, 1-based. */
  startLine: number
  /** Last line of the range, inclusive (equal to `startLine` for one line). */
  endLine: number
}

/** Longest range shown as a snippet; a longer one is cut to this many lines. */
export const maxGithubSnippetLines = 200

/** Exact host, no credentials nor port; the query string is ignored. */
const linkPattern =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/blob\/([^/?#\s]+)\/([^?#\s]+)(?:\?[^#\s]*)?#(\S+)$/
const rangePattern = /^L(\d{1,7})(?:C\d+)?(?:-L(\d{1,7})(?:C\d+)?)?$/

function decodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment)
  } catch {
    return null
  }
}

/**
 * Parses a github.com link to a line or a line range of a file. Returns
 * `null` for anything else (no line fragment, another host, a directory…).
 * The ref is the first path segment after `blob/`: branch names that contain
 * a slash are not supported, a permalink (commit SHA) always works.
 */
export function parseGithubPermalink(url: string): GithubPermalink | null {
  // No `URL` here: the shared package is built without DOM or Node typings.
  const match = linkPattern.exec(url)
  if (!match) return null
  const [, owner, repo, rawRef, rawFilePath, fragment] = match
  if (!owner || !repo || !rawRef || !rawFilePath || fragment === undefined) return null
  const rawPath = rawFilePath.split('/')
  if (rawPath.some((segment) => segment === '')) return null

  const ref = decodeSegment(rawRef)
  const pathSegments = rawPath.map(decodeSegment)
  if (ref === null || pathSegments.some((segment) => segment === null)) return null
  if (pathSegments.some((segment) => segment === '.' || segment === '..')) return null

  const range = rangePattern.exec(fragment)
  if (!range) return null
  const first = Number(range[1])
  const second = range[2] === undefined ? first : Number(range[2])
  const startLine = Math.min(first, second)
  const endLine = Math.max(first, second)
  if (startLine < 1) return null

  return { owner, repo, ref, path: pathSegments.join('/'), startLine, endLine }
}

/** Origin the raw files of public repositories are read from (CORS enabled). */
export const githubRawOrigin = 'https://raw.githubusercontent.com'

/** URL of the raw file on raw.githubusercontent.com (CORS enabled, public repositories). */
export function githubRawUrl(link: GithubPermalink): string {
  const path = link.path.split('/').map(encodeURIComponent).join('/')
  return `${githubRawOrigin}/${link.owner}/${link.repo}/${encodeURIComponent(link.ref)}/${path}`
}

/** Stable identity of a snippet, used as the key of the local cache. */
export function githubSnippetKey(link: GithubPermalink): string {
  return `${link.owner}/${link.repo}@${link.ref}:${link.path}#L${link.startLine}-L${link.endLine}`
}

/** A range of lines cut out of a file. */
export interface GithubSnippetLines {
  /** The lines of the range, joined by `\n`, without a trailing line break. */
  code: string
  startLine: number
  /** Last line actually returned (the file may be shorter, the range may be cut). */
  endLine: number
  /** Whether the range was cut to `maxGithubSnippetLines`. */
  truncated: boolean
}

/**
 * Cuts the lines of a permalink out of the content of its file. Returns
 * `null` when the range starts after the end of the file.
 */
export function extractGithubSnippet(
  content: string,
  link: Pick<GithubPermalink, 'startLine' | 'endLine'>
): GithubSnippetLines | null {
  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop()
  if (link.startLine > lines.length) return null

  const wantedEnd = Math.min(link.endLine, lines.length)
  const cutEnd = Math.min(wantedEnd, link.startLine + maxGithubSnippetLines - 1)
  return {
    code: lines.slice(link.startLine - 1, cutEnd).join('\n'),
    startLine: link.startLine,
    endLine: cutEnd,
    truncated: cutEnd < wantedEnd,
  }
}

/** File name shown in the header of a snippet: the last segment of the path. */
export function githubSnippetFileName(link: Pick<GithubPermalink, 'path'>): string {
  return link.path.slice(link.path.lastIndexOf('/') + 1)
}
