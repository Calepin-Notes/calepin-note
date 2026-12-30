import { githubRawUrl, githubSnippetKey, type GithubPermalink } from '@calepin/shared'
import { fetchGithubFile, maxGithubFileBytes } from '@/api/github'
import type { GithubSnippetRow, LocalDatabase } from '@/db/database'
import { readGithubSnippet, saveGithubSnippet, touchGithubSnippets } from '@/db/github_snippets'
import { useLocalDatabase } from '@/db/session'
import { BoundedCache } from '@/helpers/bounded_cache'
import { nowIso } from '@/helpers/clock'
import {
  fromGithubSnippetRow,
  githubSnippetFromFile,
  githubSnippetNeedsLoad,
  isGithubSnippetStale,
  isGithubSnippetUseOld,
  toGithubSnippetRow,
  type GithubSnippetFailure,
  type GithubSnippetMemo,
  type GithubSnippetState,
} from '@/helpers/github_snippets'
import type { GithubSnippetLines } from '@calepin/shared'

/**
 * Code behind the GitHub links of the preview (SPEC §8.3). The renderer is
 * synchronous: it reads what this session already knows (`cachedGithubSnippet`)
 * and the preview then asks for the rest (`loadGithubSnippets`), which looks
 * in the local cache (Dexie, so a snippet shows offline) and only then on
 * the network, and tells the previews to render again.
 *
 * - A commit SHA never changes: once cached, it is never fetched again.
 * - A branch or tag is fetched again when its copy is older than a day and
 *   the device is online; the copy stays when that fails.
 * - The cache keeps the snippets shown last: showing one writes its last use,
 *   at most once an hour.
 * - What is known belongs to the open database (one user): it is dropped
 *   when another one opens.
 */
export interface LoadGithubSnippetsOptions {
  /** `false` reads the local cache only (exports). */
  network?: boolean
}

/** Links remembered by the session at most (the oldest go first). */
const maxMemos = 500

let owner: LocalDatabase | null = null
const memos = new Map<string, GithubSnippetMemo>()
/** Loads under way, by snippet key: a second render joins them. */
const loading = new Map<string, Promise<void>>()
/**
 * Files fetched during the session, by raw URL: other ranges of the same
 * file (a range being typed) need no new request. Not used when a branch
 * copy is refreshed.
 */
let files = new BoundedCache(2 * maxGithubFileBytes, 20)
const fileRequests = new Map<string, ReturnType<typeof fetchGithubFile>>()
const listeners = new Set<() => void>()

interface Wanted {
  key: string
  link: GithubPermalink
}

interface LoadContext {
  db: LocalDatabase | null
  network: boolean
  now: number
}

function openDatabase(): LocalDatabase | null {
  try {
    return useLocalDatabase()
  } catch {
    return null
  }
}

/**
 * Forgets everything when the database (the user) is no longer the same,
 * the loads under way included: what they bring back is refused
 * (`remember`), so the new user starts their own instead of joining them.
 */
function scopeTo(db: LocalDatabase | null): void {
  if (db === owner) return
  owner = db
  memos.clear()
  loading.clear()
  files = new BoundedCache(2 * maxGithubFileBytes, 20)
}

function notify(): void {
  for (const listener of [...listeners]) listener()
}

/** Remembers a state; returns whether the preview would show something else. */
function remember(context: LoadContext, key: string, memo: GithubSnippetMemo): boolean {
  if (context.db !== owner) return false
  const before = memos.get(key)?.state
  memos.delete(key)
  memos.set(key, memo)
  if (memos.size > maxMemos) memos.delete(memos.keys().next().value ?? key)
  return JSON.stringify(before) !== JSON.stringify(memo.state)
}

const loaded = (row: GithubSnippetRow, attemptedAt: number): GithubSnippetMemo => ({
  state: { status: 'loaded', snippet: fromGithubSnippetRow(row) },
  fetchedAt: row.fetched_at,
  usedAt: row.used_at,
  attemptedAt,
})

const failed = (reason: GithubSnippetFailure, attemptedAt: number): GithubSnippetMemo => ({
  state: { status: 'failed', reason },
  fetchedAt: null,
  usedAt: null,
  attemptedAt,
})

/** Brings a snippet of the local cache into the session. */
async function recall({ key }: Wanted, context: LoadContext): Promise<boolean> {
  if (!context.db || memos.get(key)?.state.status === 'loaded') return false
  const row = await readGithubSnippet(context.db, key).catch(() => undefined)
  return row ? remember(context, key, loaded(row, 0)) : false
}

/** Writes the last use of the cached snippets among these keys, unless it was written recently. */
async function touch(keys: readonly string[], { db, now }: LoadContext): Promise<void> {
  if (!db || db !== owner) return
  const usedAt = nowIso()
  const old = keys.filter((key) => {
    const memo = memos.get(key)
    return memo?.state.status === 'loaded' && isGithubSnippetUseOld(memo.usedAt ?? '', now)
  })
  if (old.length === 0) return
  for (const key of old) {
    const memo = memos.get(key)
    if (memo) memos.set(key, { ...memo, usedAt })
  }
  // A cache that cannot be written only loses the order of its purge.
  await touchGithubSnippets(db, old, usedAt).catch(() => undefined)
}

/** The lines of a link from GitHub (one request per file at a time). */
async function download(
  link: GithubPermalink,
  useKnownFile: boolean
): Promise<GithubSnippetLines | GithubSnippetFailure> {
  const url = githubRawUrl(link)
  const known = useKnownFile ? files.get(url) : undefined
  if (known !== undefined) return githubSnippetFromFile(known, link)
  const request = fileRequests.get(url) ?? fetchGithubFile(link).finally(() => fileRequests.delete(url))
  fileRequests.set(url, request)
  const result = await request
  if (!result.ok) return result.reason
  files.set(url, result.content)
  return githubSnippetFromFile(result.content, link)
}

/**
 * Asks the network for a link with no cached copy, or with a stale one
 * (which stays when the network fails). Returns whether the preview would
 * show something else.
 */
async function refresh({ key, link }: Wanted, context: LoadContext): Promise<boolean> {
  const memo = memos.get(key)
  const cached = memo?.state.status === 'loaded' ? memo : null
  if (cached && !isGithubSnippetStale(link.ref, cached.fetchedAt ?? '', context.now)) return false
  if (!navigator.onLine) return cached ? false : remember(context, key, failed('offline', context.now))
  const result = await download(link, !cached)
  if (typeof result === 'string') {
    return remember(
      context,
      key,
      cached ? { ...cached, attemptedAt: context.now } : failed(result, context.now)
    )
  }
  const row = toGithubSnippetRow(link, result, nowIso())
  // A full or unavailable local database only costs the offline copy.
  if (context.db === owner && context.db) await saveGithubSnippet(context.db, row).catch(() => undefined)
  return remember(context, key, loaded(row, context.now))
}

async function run(wanted: readonly Wanted[], context: LoadContext): Promise<void> {
  const recalled = await Promise.all(wanted.map((item) => recall(item, context)))
  if (recalled.some(Boolean)) notify()
  await touch(
    wanted.map(({ key }) => key),
    context
  )
  if (!context.network) return
  await Promise.all(
    wanted.map(async (item) => {
      if (await refresh(item, context)) notify()
    })
  )
}

/** What the session knows about a link, `null` when nothing yet. */
export function cachedGithubSnippet(link: GithubPermalink): GithubSnippetState | null {
  if (openDatabase() !== owner) return null
  return memos.get(githubSnippetKey(link))?.state ?? null
}

/**
 * Looks for the code of these links: local cache first, then GitHub. The
 * listeners of `onGithubSnippetsChange` are told each time the preview has
 * something new to show; the promise resolves when all is settled.
 */
export function loadGithubSnippets(
  links: readonly GithubPermalink[],
  options: LoadGithubSnippetsOptions = {}
): Promise<void> {
  const context: LoadContext = { db: openDatabase(), network: options.network ?? true, now: Date.now() }
  scopeTo(context.db)
  const unique = [...new Map(links.map((link) => [githubSnippetKey(link), link]))]
  void touch(
    unique.map(([key]) => key),
    context
  )
  const wanted = unique
    .map(([key, link]) => ({ key, link }))
    .filter(({ key, link }) => githubSnippetNeedsLoad(memos.get(key), link.ref, context.now))
  // A cache-only load neither joins nor hides a load that asks the network.
  if (!context.network) return run(wanted, context)
  const fresh = wanted.filter(({ key }) => !loading.has(key))
  const joined = wanted.flatMap(({ key }) => loading.get(key) ?? [])
  if (fresh.length === 0) return Promise.all(joined).then(() => undefined)
  const task = run(fresh, context).finally(() => {
    // Only its own entries: another user's load may have taken the key since.
    const own = fresh.filter(({ key }) => loading.get(key) === task)
    for (const { key } of own) loading.delete(key)
  })
  for (const { key } of fresh) loading.set(key, task)
  return Promise.all([...joined, task]).then(() => undefined)
}

/** Forgets the failures, so the next render tries them again (the network is back). */
export function retryGithubSnippets(): void {
  const failures = [...memos].filter(([, memo]) => memo.state.status === 'failed')
  for (const [key] of failures) memos.delete(key)
}

/** Calls `listener` when a snippet has something new to show; returns how to stop. */
export function onGithubSnippetsChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Forgets everything the session knows (tests). */
export function resetGithubSnippets(): void {
  owner = null
  memos.clear()
  loading.clear()
  fileRequests.clear()
  files = new BoundedCache(2 * maxGithubFileBytes, 20)
}
