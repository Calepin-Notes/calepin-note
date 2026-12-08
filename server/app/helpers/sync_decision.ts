/**
 * What the server does with a pushed mutation, before looking at its data
 * (docs/sync-protocol.md, "Poussée").
 */
export type MutationDecision = 'create' | 'apply' | 'conflict' | 'not_found'

export interface MutationDecisionInput {
  /** The entity as read in the owner scope, or null when the owner has none. */
  current: { revision: number } | null
  baseRevision: number | null
  /** Whether the id is used by any row of the table, whatever its owner. */
  idTaken: boolean
}

/**
 * - missing entity: created when pushed as new (base 0 or null), else not
 *   found; an id held by another user is always not found;
 * - existing entity: applied on the current revision, else a conflict.
 */
export function decideMutation({
  current,
  baseRevision,
  idTaken,
}: MutationDecisionInput): MutationDecision {
  if (current) {
    return baseRevision === current.revision ? 'apply' : 'conflict'
  }
  const pushedAsNew = baseRevision === null || baseRevision === 0
  return pushedAsNew && !idTaken ? 'create' : 'not_found'
}
