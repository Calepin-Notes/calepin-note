import type { DBCore, DBCoreMutateRequest, DBCoreMutateResponse, DBCoreTable, Middleware } from 'dexie'
import type { Note } from '@calepin/shared'
import { noteSummary } from '@/helpers/note_summary'

/**
 * Keeps the local `note_summaries` table (every note field but the body,
 * plus its excerpt) in step with `notes`, in the same transaction, whoever
 * writes: the stores, the sync engine (pulls, push results, conflicts),
 * tests writing the table directly. The note list mirrors summaries only,
 * so saving a draft never reads every note body again (SPEC §12).
 *
 * A Dexie DBCore middleware: every read-write transaction that includes
 * `notes` also includes `note_summaries`, and each mutation of `notes` is
 * repeated on `note_summaries` once it succeeded.
 */
export const notesTable = 'notes'
export const noteSummariesTable = 'note_summaries'

/** The summary mutation matching a successful mutation of `notes`. */
export function summaryMutation(req: DBCoreMutateRequest, res: DBCoreMutateResponse): DBCoreMutateRequest {
  const { trans } = req
  if (req.type === 'delete') return { type: 'delete', trans, keys: req.keys }
  if (req.type === 'deleteRange') return { type: 'deleteRange', trans, range: req.range }
  const stored = (req.values as readonly Note[]).filter((_, index) => !res.failures[index])
  return { type: 'put', trans, values: stored.map(noteSummary) }
}

/** Stores a transaction needs: `note_summaries` follows `notes` in a write. */
export function withSummaries(stores: readonly string[], mode: 'readonly' | 'readwrite'): string[] {
  const needed = mode === 'readwrite' && stores.includes(notesTable) && !stores.includes(noteSummariesTable)
  return needed ? [...stores, noteSummariesTable] : [...stores]
}

function notesWithSummaries(notes: DBCoreTable, summaries: () => DBCoreTable): DBCoreTable {
  return {
    ...notes,
    mutate: (req) =>
      notes.mutate(req).then((res) =>
        summaries()
          .mutate(summaryMutation(req, res))
          .then(() => res)
      ),
  }
}

export const noteSummariesMiddleware: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'NoteSummaries',
  create: (down) => {
    // The stack is also built for the older schemas an upgrade goes through.
    if (!down.schema.tables.some((table) => table.name === noteSummariesTable)) return {}
    return {
      transaction: (stores, mode, options) => down.transaction(withSummaries(stores, mode), mode, options),
      table: (name) => {
        const table = down.table(name)
        return name === notesTable ? notesWithSummaries(table, () => down.table(noteSummariesTable)) : table
      },
    }
  },
}
