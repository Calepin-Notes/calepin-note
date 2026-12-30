import type { GithubSnippetRow, LocalDatabase } from './database'

/**
 * Local cache of GitHub code snippets (SPEC §8.3): what the preview shows
 * offline. Device-local, so no outbox entry.
 */

/** Rows kept at most; the ones not shown for the longest time go first. */
export const maxGithubSnippetRows = 200

export function readGithubSnippet(db: LocalDatabase, key: string): Promise<GithubSnippetRow | undefined> {
  return db.github_snippets.get(key)
}

/** Stores a snippet, then drops the rows used longest ago beyond `maxRows`. */
export async function saveGithubSnippet(
  db: LocalDatabase,
  row: GithubSnippetRow,
  maxRows = maxGithubSnippetRows
): Promise<void> {
  await db.transaction('rw', db.github_snippets, async () => {
    await db.github_snippets.put(row)
    const excess = (await db.github_snippets.count()) - maxRows
    if (excess <= 0) return
    const unused = await db.github_snippets.orderBy('used_at').limit(excess).primaryKeys()
    await db.github_snippets.bulkDelete(unused)
  })
}

/** Writes when these snippets were last shown; a row dropped meanwhile does not come back. */
export async function touchGithubSnippets(
  db: LocalDatabase,
  keys: readonly string[],
  usedAt: string
): Promise<void> {
  await db.github_snippets.where('key').anyOf(keys).modify({ used_at: usedAt })
}
