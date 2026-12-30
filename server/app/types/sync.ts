import type { DateTime } from 'luxon'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import type { PulledEntity, SyncEntity, SyncedEntityBase } from '@calepin/shared'
import type AgentActivity from '#models/agent_activity'
import type Attachment from '#models/attachment'
import type SharedNote from '#models/shared_note'
import type { SyncedRowFields } from '#helpers/synced_wire'

/**
 * Server-side types of the sync domain (the wire contracts live in
 * `@calepin/shared`).
 */

/** A loaded row of a synced model. */
export interface SyncedRow extends LucidRow, SyncedRowFields {
  createdAt: DateTime
  updatedAt: DateTime
}

/** A synced Lucid model class (notebooks, notes, tags, note_tags, templates, assistant_prompts). */
export type SyncedModel = LucidModel & { new (): SyncedRow }

/** A payload that passed its entity validator (wire keys, parsed dates). */
export type ValidatedPayload = Record<string, unknown>

/** A reference from one synced entity to another of the same user. */
export interface SyncReference {
  field: string
  entity: SyncEntity
}

/** Uniqueness rule whose violation answers `rejected` / `duplicate`. */
export type SyncUniqueRule = 'tagName' | 'noteTagPair'

/**
 * Everything the sync services need to know about one synced entity.
 * Methods (not function properties) so that each entry may narrow the row
 * type to its own model.
 */
export interface SyncedEntityDefinition {
  model: SyncedModel
  /** Entity fields a client may send (wire keys), besides the common ones. */
  fields: readonly string[]
  /** Entity fields that accept `null`. */
  nullable: readonly string[]
  /** Fields a payload must carry to create the entity. */
  requiredOnCreate: readonly string[]
  references: readonly SyncReference[]
  unique: SyncUniqueRule | null
  validate(data: unknown): Promise<ValidatedPayload>
  toWire(row: SyncedRow): SyncedEntityBase
}

/** A row a pull may return: a synced entity, or a pull-only one. */
export type PulledRow = SyncedRow | AgentActivity | Attachment | SharedNote

/** Answer of a pull before serialization: rows tagged with their entity. */
export interface SyncChangeRow {
  entity: PulledEntity
  row: PulledRow
}

/** A model a pull reads, owner-scoped, in `sync_seq` order. */
export type PulledModel = LucidModel & { new (): PulledRow & { userId: string } }
