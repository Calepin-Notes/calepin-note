import type { Notebook } from '@calepin/shared'
import { touch } from './entities'

/**
 * Two devices may each create a default notebook before their first sync:
 * the one with the smallest id keeps the flag, the others lose it
 * (docs/sync-protocol.md "Carnet par défaut"). Returns the notebooks to
 * write (empty when there is nothing to fix).
 */
export function reconcileDefaultNotebooks(notebooks: readonly Notebook[], now: string): Notebook[] {
  const defaults = notebooks
    .filter((notebook) => notebook.is_default && notebook.deleted_at === null)
    .toSorted((a, b) => (a.id < b.id ? -1 : 1))
  return defaults.slice(1).map((notebook) => touch(notebook, { is_default: false }, now))
}
