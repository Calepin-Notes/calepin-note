import vine from '@vinejs/vine'
import { catalogKeyPattern, entityFieldLimits, noteStatuses, pastelTokens } from '@calepin/shared'
import { isoDateTime } from '#validators/rules/iso_date_time'
import { nulFreeString } from '#validators/rules/nul_free'

/**
 * Payload (`data`) of a pushed mutation, one validator per synced entity.
 * Every field is optional: an update may omit fields it does not change,
 * and the fields required to create an entity are checked by the push
 * service. `deleted_at` is read by upserts: null keeps or makes the entity
 * live (a restore), a date deletes it. Keys outside the entity are refused before validation; the
 * server-owned fields (`user_id`, `revision`, `sync_seq`) are ignored.
 * Strings never hold a NUL character and dates stay within the years
 * 0001-9999 in UTC: both would make PostgreSQL fail the whole write.
 */
const clientTimestamps = {
  created_at: isoDateTime().optional(),
  updated_at: isoDateTime().optional(),
  deleted_at: isoDateTime().nullable().optional(),
}

const flag = () => vine.boolean({ strict: true }).optional()

export const notebookDataValidator = vine.create({
  name: nulFreeString().minLength(1).maxLength(entityFieldLimits.notebookName).optional(),
  parent_id: nulFreeString().uuid().nullable().optional(),
  position: vine.number({ strict: true }).optional(),
  icon: nulFreeString().maxLength(entityFieldLimits.notebookIcon).nullable().optional(),
  is_default: flag(),
  ...clientTimestamps,
})

export const noteDataValidator = vine.create({
  title: nulFreeString().maxLength(entityFieldLimits.title).optional(),
  body: nulFreeString().maxLength(entityFieldLimits.body).optional(),
  status: vine.enum(noteStatuses).optional(),
  pinned: flag(),
  notebook_id: nulFreeString().uuid().optional(),
  trashed_at: isoDateTime().nullable().optional(),
  agent_unread: flag(),
  ...clientTimestamps,
})

export const tagDataValidator = vine.create({
  name: nulFreeString().minLength(1).maxLength(entityFieldLimits.tagName).optional(),
  color: vine.enum(pastelTokens).optional(),
  ...clientTimestamps,
})

export const noteTagDataValidator = vine.create({
  note_id: nulFreeString().uuid().optional(),
  tag_id: nulFreeString().uuid().optional(),
  ...clientTimestamps,
})

export const templateDataValidator = vine.create({
  title: nulFreeString().maxLength(entityFieldLimits.title).optional(),
  body: nulFreeString().maxLength(entityFieldLimits.body).optional(),
  catalog_key: nulFreeString()
    .maxLength(entityFieldLimits.catalogKey)
    .regex(catalogKeyPattern)
    .nullable()
    .optional(),
  ...clientTimestamps,
})

export const assistantPromptDataValidator = vine.create({
  name: nulFreeString().minLength(1).maxLength(entityFieldLimits.promptName).optional(),
  instruction: nulFreeString()
    .minLength(1)
    .maxLength(entityFieldLimits.promptInstruction)
    .optional(),
  ...clientTimestamps,
})
