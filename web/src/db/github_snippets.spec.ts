import { afterEach, beforeEach, expect, test } from 'vitest'
import type { GithubSnippetRow, LocalDatabase } from './database'
import { readGithubSnippet, saveGithubSnippet, touchGithubSnippets } from './github_snippets'
import { closeTestDatabase, freshTestDatabase } from './test_database'

let db: LocalDatabase

beforeEach(async () => {
  db = await freshTestDatabase()
})
afterEach(closeTestDatabase)

const row = (key: string, fetchedAt: string, usedAt = fetchedAt): GithubSnippetRow => ({
  key,
  code: `code of ${key}`,
  start_line: 1,
  end_line: 2,
  truncated: false,
  fetched_at: fetchedAt,
  used_at: usedAt,
})

test('reads back a stored snippet, and nothing for an unknown key', async () => {
  const stored = row('o/r@main:a.ts#L1-L2', '2026-12-10T10:00:00.000Z')

  await saveGithubSnippet(db, stored)

  expect(await readGithubSnippet(db, stored.key)).toEqual(stored)
  expect(await readGithubSnippet(db, 'other')).toBeUndefined()
})

test('replaces the row of the same key', async () => {
  await saveGithubSnippet(db, row('k', '2026-12-10T10:00:00.000Z'))

  await saveGithubSnippet(db, { ...row('k', '2026-12-11T10:00:00.000Z'), code: 'newer' })

  expect(await db.github_snippets.count()).toBe(1)
  expect((await readGithubSnippet(db, 'k'))?.code).toBe('newer')
})

test('drops the rows used longest ago beyond the limit, whenever they were fetched', async () => {
  await saveGithubSnippet(db, row('unused', '2026-12-01T00:00:00.000Z'), 2)
  await saveGithubSnippet(db, row('shown', '2026-11-01T00:00:00.000Z', '2026-12-05T00:00:00.000Z'), 2)

  await saveGithubSnippet(db, row('new', '2026-12-10T00:00:00.000Z'), 2)

  expect((await db.github_snippets.toCollection().primaryKeys()).toSorted()).toEqual(['new', 'shown'])
})

test('writes no outbox entry: the cache is not synced', async () => {
  await saveGithubSnippet(db, row('k', '2026-12-10T10:00:00.000Z'))

  expect(await db.outbox.count()).toBe(0)
})

test('writes the last use of the rows still there, without bringing back the others', async () => {
  await saveGithubSnippet(db, row('a', '2026-12-01T00:00:00.000Z'))
  await saveGithubSnippet(db, row('b', '2026-12-01T00:00:00.000Z'))

  await touchGithubSnippets(db, ['a', 'gone'], '2026-12-10T00:00:00.000Z')

  expect(await db.github_snippets.toArray()).toEqual([
    row('a', '2026-12-01T00:00:00.000Z', '2026-12-10T00:00:00.000Z'),
    row('b', '2026-12-01T00:00:00.000Z'),
  ])
})
