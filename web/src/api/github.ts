import { githubRawUrl, type GithubPermalink } from '@calepin/shared'

/**
 * Raw files of public GitHub repositories, for the code snippets of the
 * preview (SPEC §8.3). The only request the app sends outside its own
 * server: no cookie, no referrer, no token, nothing of the note; the URL is
 * always built by `githubRawUrl` (raw.githubusercontent.com) and a redirect
 * elsewhere is refused.
 */

/** Larger files are not read. */
export const maxGithubFileBytes = 2_000_000
const defaultTimeoutMs = 10_000

export type GithubFileFailure = 'not_found' | 'too_large' | 'network'
export type GithubFileResult = { ok: true; content: string } | { ok: false; reason: GithubFileFailure }

export interface GithubFileOptions {
  timeoutMs?: number
  maxBytes?: number
}

const failure = (reason: GithubFileFailure): GithubFileResult => ({ ok: false, reason })

/** The body as text, or `null` once it exceeds `maxBytes` (the rest is not downloaded). */
async function readCapped(response: Response, maxBytes: number): Promise<string | null> {
  const reader = response.body?.getReader()
  if (!reader) {
    const bytes = await response.arrayBuffer()
    return bytes.byteLength > maxBytes ? null : new TextDecoder().decode(bytes)
  }
  const decoder = new TextDecoder()
  let received = 0
  let text = ''
  // A stream is read chunk after chunk, stopping as soon as the cap is passed.
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    received += chunk.value.byteLength
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    text += decoder.decode(chunk.value, { stream: true })
  }
  return text + decoder.decode()
}

/** Fetches the file a permalink points to. Never throws: failures are a result. */
export async function fetchGithubFile(
  link: GithubPermalink,
  options: GithubFileOptions = {}
): Promise<GithubFileResult> {
  const { timeoutMs = defaultTimeoutMs, maxBytes = maxGithubFileBytes } = options
  try {
    const response = await fetch(githubRawUrl(link), {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (response.status === 404) return failure('not_found')
    if (!response.ok) return failure('network')
    if (Number(response.headers.get('content-length') ?? 0) > maxBytes) return failure('too_large')
    const content = await readCapped(response, maxBytes)
    return content === null ? failure('too_large') : { ok: true, content }
  } catch {
    return failure('network')
  }
}
