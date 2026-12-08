import vine from '@vinejs/vine'
import { entityFieldLimits, noteStatuses, pastelTokens } from '@calepin/shared'
import { isoDateTime } from '#validators/rules/iso_date_time'

/**
 * Payload (`data`) of a pushed mutation, one validator per synced entity.
 * Every field is optional: an update may omit fields it does not change,
 * and the fields required to create an entity are checked by the push
 * service. `deleted_at` is read by upserts: null keeps or makes the entity
 * live (a restore), a date deletes it. Keys outside the entity are refused before validation; the
 * server-owned fields (`user_id`, `revision`, `sync_seq`) are ignored.
 */
const clientTimestamps = {
  created_at: isoDateTime().optional(),
  updated_at: isoDateTime().optional(),
  deleted_at: isoDateTime().nullable().optional(),
}

const flag = () => vine.boolean({ strict: true }).optional()

export const notebookDataValidator = vine.create({
  name: vine.string().minLength(1).maxLength(entityFieldLimits.notebookName).optional(),
  parent_id: vine.string().uuid().nullable().optional(),
  position: vine.number({ strict: true }).optional(),
  icon: vine.string().maxLength(entityFieldLimits.notebookIcon).nullable().optional(),
  is_default: flag(),
  ...clientTimestamps,
})

export const noteDataValidator = vine.create({
  title: vine.string().maxLength(entityFieldLimits.title).optional(),
  body: vine.string().maxLength(entityFieldLimits.body).optional(),
  status: vine.enum(noteStatuses).optional(),
  pinned: flag(),
  notebook_id: vine.string().uuid().optional(),
  trashed_at: isoDateTime().nullable().optional(),
  agent_unread: flag(),
  ...clientTimestamps,
})

export const tagDataValidator = vine.create({
  name: vine.string().minLength(1).maxLength(entityFieldLimits.tagName).optional(),
  color: vine.enum(pastelTokens).optional(),
  ...clientTimestamps,
})

export const noteTagDataValidator = vine.create({
  note_id: vine.string().uuid().optional(),
  tag_id: vine.string().uuid().optional(),
  ...clientTimestamps,
})

export const templateDataValidator = vine.create({
  title: vine.string().maxLength(entityFieldLimits.title).optional(),
  body: vine.string().maxLength(entityFieldLimits.body).optional(),
  ...clientTimestamps,
})
