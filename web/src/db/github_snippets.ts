import type { GithubSnippetRow, LocalDatabase } from './database'

/**
 * Local cache of GitHub code snippets (SPEC §8.3): what the preview shows
 * offline. Device-local, so no outbox entry.
 */

/** Rows kept at most; the ones fetched longest ago go first. */
export const maxGithubSnippetRows = 200

export function readGithubSnippet(db: LocalDatabase, key: string): Promise<GithubSnippetRow | undefined> {
  return db.github_snippets.get(key)
}

/** Stores a snippet, then drops the oldest rows beyond `maxRows`. */
export async function saveGithubSnippet(
  db: LocalDatabase,
  row: GithubSnippetRow,
  maxRows = maxGithubSnippetRows
): Promise<void> {
  await db.transaction('rw', db.github_snippets, async () => {
    await db.github_snippets.put(row)
    const excess = (await db.github_snippets.count()) - maxRows
    if (excess <= 0) return
    const oldest = await db.github_snippets.orderBy('fetched_at').limit(excess).primaryKeys()
    await db.github_snippets.bulkDelete(oldest)
  })
}
