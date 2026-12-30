import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { parseGithubPermalink, type GithubPermalink } from '@calepin/shared'
import { fetchGithubFile, type GithubFileResult } from '@/api/github'
import type { LocalDatabase } from '@/db/database'
import { closeTestDatabase, freshTestDatabase } from '@/db/test_database'
import { githubSnippetMaxAgeMs, githubSnippetRetryMs, githubSnippetUseMs } from '@/helpers/github_snippets'
import {
  cachedGithubSnippet,
  loadGithubSnippets,
  onGithubSnippetsChange,
  resetGithubSnippets,
  retryGithubSnippets,
} from './github_snippets'

vi.mock('@/api/github', async (original) => ({
  ...(await original<typeof import('@/api/github')>()),
  fetchGithubFile: vi.fn(),
}))

const sha = 'c'.repeat(40)
const start = Date.parse('2026-12-10T12:00:00.000Z')
const file = 'one\ntwo\nthree\nfour\n'
let db: LocalDatabase
let online = true

function permalink(ref = 'main', range = 'L2-L3', path = 'src/a.ts'): GithubPermalink {
  const link = parseGithubPermalink(`https://github.com/acme/tools/blob/${ref}/${path}#${range}`)
  if (!link) throw new Error('link expected')
  return link
}

const answers = (...results: GithubFileResult[]) => {
  const mock = vi.mocked(fetchGithubFile)
  mock.mockReset()
  for (const result of results.slice(0, -1)) mock.mockResolvedValueOnce(result)
  const last = results.at(-1)
  if (last) mock.mockResolvedValue(last)
  return mock
}
const ok = (content = file): GithubFileResult => ({ ok: true, content })
const failure = (reason: 'not_found' | 'too_large' | 'network'): GithubFileResult => ({ ok: false, reason })

/** A new session on the same device: memory is gone, the database stays. */
const newSession = () => resetGithubSnippets()

beforeEach(async () => {
  // Only the clock is faked: IndexedDB needs real timers.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(start)
  online = true
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online)
  resetGithubSnippets()
  db = await freshTestDatabase()
})

afterEach(() => {
  closeTestDatabase()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('knows nothing of a link before it is loaded', () => {
  expect(cachedGithubSnippet(permalink())).toBeNull()
})

test('fetches the lines, remembers them and stores them in the local cache', async () => {
  const fetch = answers(ok())
  const link = permalink()

  await loadGithubSnippets([link])

  expect(fetch).toHaveBeenCalledTimes(1)
  expect(cachedGithubSnippet(link)).toEqual({
    status: 'loaded',
    snippet: { code: 'two\nthree', startLine: 2, endLine: 3, truncated: false },
  })
  expect(await db.github_snippets.toArray()).toEqual([
    {
      key: 'acme/tools@main:src/a.ts#L2-L3',
      code: 'two\nthree',
      start_line: 2,
      end_line: 3,
      truncated: false,
      fetched_at: '2026-12-10T12:00:00.000Z',
      used_at: '2026-12-10T12:00:00.000Z',
    },
  ])
})

test('tells its listeners when there is something new to show, until they stop listening', async () => {
  answers(ok())
  const listener = vi.fn()
  const stop = onGithubSnippetsChange(listener)

  await loadGithubSnippets([permalink()])
  expect(listener).toHaveBeenCalledTimes(1)

  stop()
  await loadGithubSnippets([permalink('main', 'L1')])
  expect(listener).toHaveBeenCalledTimes(1)
})

test('asks once for a link met several times, and not again once known', async () => {
  const fetch = answers(ok())
  const link = permalink()

  await Promise.all([loadGithubSnippets([link, permalink()]), loadGithubSnippets([link])])
  await loadGithubSnippets([link])

  expect(fetch).toHaveBeenCalledTimes(1)
})

test('another range of a file already fetched needs no new request', async () => {
  const fetch = answers(ok())

  await loadGithubSnippets([permalink('main', 'L1')])
  await loadGithubSnippets([permalink('main', 'L3-L4')])

  expect(fetch).toHaveBeenCalledTimes(1)
  expect(cachedGithubSnippet(permalink('main', 'L3-L4'))).toMatchObject({
    status: 'loaded',
    snippet: { code: 'three\nfour' },
  })
})

test('shows the local copy in a new session without the network', async () => {
  answers(ok())
  await loadGithubSnippets([permalink()])
  newSession()
  const fetch = answers(failure('network'))
  online = false
  const listener = vi.fn()
  onGithubSnippetsChange(listener)

  await loadGithubSnippets([permalink()])

  expect(fetch).not.toHaveBeenCalled()
  expect(cachedGithubSnippet(permalink())).toMatchObject({
    status: 'loaded',
    snippet: { code: 'two\nthree' },
  })
  expect(listener).toHaveBeenCalledTimes(1)
})

test('a commit is never fetched again once cached, however old', async () => {
  answers(ok())
  await loadGithubSnippets([permalink(sha)])
  newSession()
  vi.setSystemTime(start + 400 * githubSnippetMaxAgeMs)
  const fetch = answers(ok('changed\nchanged\nchanged\n'))

  await loadGithubSnippets([permalink(sha)])

  expect(fetch).not.toHaveBeenCalled()
  expect(cachedGithubSnippet(permalink(sha))).toMatchObject({ snippet: { code: 'two\nthree' } })
})

test('a branch is not fetched again while its copy is recent', async () => {
  answers(ok())
  await loadGithubSnippets([permalink()])
  newSession()
  vi.setSystemTime(start + githubSnippetMaxAgeMs - 60_000)
  const fetch = answers(ok('new\nnew\nnew\n'))

  await loadGithubSnippets([permalink()])

  expect(fetch).not.toHaveBeenCalled()
})

test('a branch copy older than a day is shown at once, then replaced by a fresh one', async () => {
  answers(ok())
  await loadGithubSnippets([permalink()])
  newSession()
  vi.setSystemTime(start + githubSnippetMaxAgeMs + 60_000)
  const shown: (string | undefined)[] = []
  const link = permalink()
  onGithubSnippetsChange(() => {
    const state = cachedGithubSnippet(link)
    shown.push(state?.status === 'loaded' ? state.snippet.code : state?.status)
  })
  const fetch = answers(ok('one\nTWO\nTHREE\n'))

  await loadGithubSnippets([link])

  expect(fetch).toHaveBeenCalledTimes(1)
  expect(shown).toEqual(['two\nthree', 'TWO\nTHREE'])
  const row = await db.github_snippets.get('acme/tools@main:src/a.ts#L2-L3')
  expect(row?.code).toBe('TWO\nTHREE')
  expect(row?.fetched_at).toBe(new Date(start + githubSnippetMaxAgeMs + 60_000).toISOString())
})

test('an old branch copy stays when it cannot be refreshed, and is not retried at once', async () => {
  answers(ok())
  await loadGithubSnippets([permalink()])
  newSession()
  vi.setSystemTime(start + 2 * githubSnippetMaxAgeMs)
  const fetch = answers(failure('not_found'))

  await loadGithubSnippets([permalink()])
  await loadGithubSnippets([permalink()])

  expect(fetch).toHaveBeenCalledTimes(1)
  expect(cachedGithubSnippet(permalink())).toMatchObject({
    status: 'loaded',
    snippet: { code: 'two\nthree' },
  })
  expect((await db.github_snippets.get('acme/tools@main:src/a.ts#L2-L3'))?.code).toBe('two\nthree')
})

test('an old branch copy is not refreshed offline', async () => {
  answers(ok())
  await loadGithubSnippets([permalink()])
  newSession()
  vi.setSystemTime(start + 2 * githubSnippetMaxAgeMs)
  online = false
  const fetch = answers(ok())

  await loadGithubSnippets([permalink()])

  expect(fetch).not.toHaveBeenCalled()
  expect(cachedGithubSnippet(permalink())).toMatchObject({ status: 'loaded' })
})

test.each(['not_found', 'too_large', 'network'] as const)(
  'remembers a %s failure without storing anything',
  async (reason) => {
    answers(failure(reason))

    await loadGithubSnippets([permalink()])

    expect(cachedGithubSnippet(permalink())).toEqual({ status: 'failed', reason })
    expect(await db.github_snippets.count()).toBe(0)
  }
)

test('a binary file fails with its own reason, stores nothing and is not asked again for another range', async () => {
  const fetch = answers(ok('\uFFFDPNG\n\0\0\nIHDR\n'))
  const first = permalink('main', 'L1', 'logo.png')
  const other = permalink('main', 'L2-L3', 'logo.png')

  await loadGithubSnippets([first])
  await loadGithubSnippets([other])

  expect(cachedGithubSnippet(first)).toEqual({ status: 'failed', reason: 'binary' })
  expect(cachedGithubSnippet(other)).toEqual({ status: 'failed', reason: 'binary' })
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(await db.github_snippets.count()).toBe(0)
})

const usedAt = async () => (await db.github_snippets.toArray()).map((row) => row.used_at)

test('showing a cached snippet in a new session writes its last use, not its fetch date', async () => {
  answers(ok())
  await loadGithubSnippets([permalink(sha)])
  newSession()
  vi.setSystemTime(start + 30 * githubSnippetMaxAgeMs)

  await loadGithubSnippets([permalink(sha)])

  expect(await db.github_snippets.toArray()).toMatchObject([
    {
      fetched_at: new Date(start).toISOString(),
      used_at: new Date(start + 30 * githubSnippetMaxAgeMs).toISOString(),
    },
  ])
})

test('a snippet shown all along is marked as used once an hour at most', async () => {
  answers(ok())
  await loadGithubSnippets([permalink(sha)])
  const write = vi.spyOn(db.github_snippets, 'where')

  vi.setSystemTime(start + githubSnippetUseMs - 1000)
  await loadGithubSnippets([permalink(sha)])
  expect(write).not.toHaveBeenCalled()

  vi.setSystemTime(start + githubSnippetUseMs + 1000)
  await loadGithubSnippets([permalink(sha)])
  await loadGithubSnippets([permalink(sha)])
  expect(write).toHaveBeenCalledTimes(1)
  await vi.waitFor(async () =>
    expect(await usedAt()).toEqual([new Date(start + githubSnippetUseMs + 1000).toISOString()])
  )
})

test('lines past the end of the file are not found', async () => {
  answers(ok('only\n'))

  await loadGithubSnippets([permalink('main', 'L10-L12')])

  expect(cachedGithubSnippet(permalink('main', 'L10-L12'))).toEqual({ status: 'failed', reason: 'not_found' })
})

test('offline with no copy: fails without a request, and tries again when asked to', async () => {
  const fetch = answers(ok())
  online = false

  await loadGithubSnippets([permalink()])
  expect(cachedGithubSnippet(permalink())).toEqual({ status: 'failed', reason: 'offline' })
  expect(fetch).not.toHaveBeenCalled()

  online = true
  await loadGithubSnippets([permalink()])
  expect(fetch).not.toHaveBeenCalled()

  retryGithubSnippets()
  expect(cachedGithubSnippet(permalink())).toBeNull()
  await loadGithubSnippets([permalink()])
  expect(cachedGithubSnippet(permalink())).toMatchObject({ status: 'loaded' })
})

test('a failure is tried again after a while', async () => {
  const fetch = answers(failure('network'), ok())
  await loadGithubSnippets([permalink()])

  vi.setSystemTime(start + githubSnippetRetryMs + 1000)
  await loadGithubSnippets([permalink()])

  expect(fetch).toHaveBeenCalledTimes(2)
  expect(cachedGithubSnippet(permalink())).toMatchObject({ status: 'loaded' })
})

test('reading the cache only never asks the network and leaves unknown links unknown', async () => {
  const fetch = answers(ok())
  await loadGithubSnippets([permalink()])
  newSession()
  fetch.mockClear()
  const unknown = permalink('main', 'L1', 'other.ts')

  await loadGithubSnippets([permalink(), unknown], { network: false })

  expect(fetch).not.toHaveBeenCalled()
  expect(cachedGithubSnippet(permalink())).toMatchObject({ status: 'loaded' })
  expect(cachedGithubSnippet(unknown)).toBeNull()
})

test('what one user loaded is not shown to the next one', async () => {
  answers(ok())
  await loadGithubSnippets([permalink()])

  await freshTestDatabase('0190c0de-0000-7000-8000-000000000002')

  expect(cachedGithubSnippet(permalink())).toBeNull()
})

test('still shows the code when the local database refuses the write', async () => {
  answers(ok())
  vi.spyOn(db.github_snippets, 'put').mockRejectedValue(new Error('quota'))

  await loadGithubSnippets([permalink()])

  expect(cachedGithubSnippet(permalink())).toMatchObject({ status: 'loaded' })
})

test('works without an open database, from the network only', async () => {
  closeTestDatabase()
  answers(ok())

  await loadGithubSnippets([permalink()])

  expect(cachedGithubSnippet(permalink())).toMatchObject({
    status: 'loaded',
    snippet: { code: 'two\nthree' },
  })
})

test('a load under way when the user changes does not keep the next user from loading', async () => {
  let answer: (result: GithubFileResult) => void = () => undefined
  const fetch = vi.mocked(fetchGithubFile)
  fetch.mockReset()
  fetch.mockImplementation(() => new Promise<GithubFileResult>((resolve) => (answer = resolve)))
  const link = permalink()
  const previous = loadGithubSnippets([link])
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))

  const next = await freshTestDatabase('0190c0de-0000-7000-8000-000000000002')
  const changed = vi.fn()
  const stop = onGithubSnippetsChange(changed)
  const mine = loadGithubSnippets([link])
  answer(ok())
  await Promise.all([previous, mine])
  stop()

  // Not joined to the previous user's load, whose result is refused.
  expect(cachedGithubSnippet(link)).toMatchObject({ status: 'loaded', snippet: { code: 'two\nthree' } })
  expect(changed).toHaveBeenCalled()
  expect(await next.github_snippets.count()).toBe(1)
})
