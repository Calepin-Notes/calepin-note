import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { SyncEntity } from '@calepin/shared'
import type { SyncReference, SyncUniqueRule, SyncedRow } from '#types/sync'
import Notebook from '#models/notebook'
import Tag from '#models/tag'
import NoteTag from '#models/note_tag'
import OwnedRepository from '#services/owned_repository'
import { syncedEntities } from '#services/sync_entities'

/** Deepest notebook nesting walked when looking for a cycle. */
const maxNotebookDepth = 100

export interface IntegrityCheckInput {
  trx: TransactionClientContract
  ownerId: string
  entity: SyncEntity
  id: string
  /** Resulting record, wire keys: current values overlaid with the payload. */
  values: Record<string, unknown>
  /** False for a tombstone: deleted rows take part in no uniqueness rule. */
  live: boolean
}

export type IntegrityProblem = { reason: 'invalid' } | { reason: 'duplicate'; existing: SyncedRow }

/**
 * Cross-row rules of a pushed entity (docs/sync-protocol.md): references
 * point to entities of the same user, notebooks form a tree, tag names and
 * note-tag pairs are unique among live rows.
 */
export default class SyncIntegrityService {
  /**
   * First rule the record breaks, or null when it may be written.
   */
  async check(input: IntegrityCheckInput): Promise<IntegrityProblem | null> {
    if (!(await this.referencesExist(input)) || (await this.createsNotebookCycle(input))) {
      return { reason: 'invalid' }
    }
    const rule = syncedEntities[input.entity].unique
    const existing = rule && input.live ? await this.findDuplicate(input, rule) : null
    return existing ? { reason: 'duplicate', existing } : null
  }

  /**
   * Checked one after the other: they share the transaction's connection,
   * which runs a single query at a time.
   */
  private async referencesExist(input: IntegrityCheckInput): Promise<boolean> {
    for (const reference of syncedEntities[input.entity].references) {
      if (!(await this.referenceExists(input, reference))) {
        return false
      }
    }
    return true
  }

  /**
   * A null or absent reference is valid (optional parent); otherwise the
   * target must belong to the owner (soft-deleted targets included: an
   * offline device may still reference them).
   */
  private async referenceExists(
    input: IntegrityCheckInput,
    reference: SyncReference
  ): Promise<boolean> {
    const targetId = input.values[reference.field]
    if (targetId === null || targetId === undefined) {
      return true
    }
    const repository = new OwnedRepository(
      syncedEntities[reference.entity].model,
      input.ownerId,
      input.trx
    )
    return Boolean(await repository.find(String(targetId)))
  }

  private async createsNotebookCycle(input: IntegrityCheckInput): Promise<boolean> {
    if (input.entity !== 'notebooks') {
      return false
    }
    const notebooks = new OwnedRepository(Notebook, input.ownerId, input.trx)
    let ancestorId = (input.values.parent_id as string | null | undefined) ?? null
    // Walks up one parent at a time: each step depends on the previous one.
    for (let depth = 0; ancestorId && depth < maxNotebookDepth; depth++) {
      if (ancestorId === input.id) {
        return true
      }
      const ancestor = await notebooks.find(ancestorId)
      ancestorId = ancestor?.parentId ?? null
    }
    return ancestorId !== null
  }

  private findDuplicate(
    input: IntegrityCheckInput,
    rule: SyncUniqueRule
  ): Promise<SyncedRow | null> {
    const finders: Record<SyncUniqueRule, () => Promise<SyncedRow | null>> = {
      tagName: () =>
        new OwnedRepository(Tag, input.ownerId, input.trx)
          .query()
          .whereNull('tags.deleted_at')
          .whereNot('tags.id', input.id)
          .whereRaw('lower(tags.name) = lower(?)', [String(input.values.name)])
          .first(),
      noteTagPair: () =>
        new OwnedRepository(NoteTag, input.ownerId, input.trx)
          .query()
          .whereNull('note_tags.deleted_at')
          .whereNot('note_tags.id', input.id)
          .where('note_tags.note_id', String(input.values.note_id))
          .where('note_tags.tag_id', String(input.values.tag_id))
          .first(),
    }
    return finders[rule]()
  }
}
