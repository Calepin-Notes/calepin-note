import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import { faker } from '@faker-js/faker'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient } from '@japa/api-client'
import {
  noteStatuses,
  pastelTokens,
  type SyncEntity,
  type SyncMutation,
  type SyncOp,
} from '@calepin/shared'
import type User from '#models/user'
import Note from '#models/note'
import { NoteFactory } from '#database/factories/note_factory'

type Payload = Record<string, unknown>

/**
 * Common fields a client sends with every record (it pushes the whole local
 * row). The server ignores `user_id`, `revision` and `sync_seq`.
 */
function clientFields(id: string): Payload {
  const now = new Date().toISOString()
  return {
    id,
    user_id: uuidv7(),
    revision: 0,
    sync_seq: 0,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  }
}

export function notebookPayload(id: string, overrides: Payload = {}): Payload {
  return {
    ...clientFields(id),
    name: faker.word.noun({ length: { min: 3, max: 12 } }),
    parent_id: null,
    position: faker.number.int({ min: 1, max: 100 }),
    icon: null,
    is_default: false,
    ...overrides,
  }
}

export function notePayload(id: string, notebookId: string, overrides: Payload = {}): Payload {
  return {
    ...clientFields(id),
    title: faker.lorem.sentence({ min: 2, max: 5 }),
    body: faker.lorem.paragraphs(2),
    status: faker.helpers.arrayElement(noteStatuses),
    pinned: false,
    notebook_id: notebookId,
    trashed_at: null,
    agent_unread: false,
    ...overrides,
  }
}

export function tagPayload(id: string, overrides: Payload = {}): Payload {
  return {
    ...clientFields(id),
    name: `${faker.word.adjective()}-${faker.string.alphanumeric(5)}`,
    color: faker.helpers.arrayElement(pastelTokens),
    ...overrides,
  }
}

export function noteTagPayload(id: string, noteId: string, tagId: string): Payload {
  return { ...clientFields(id), note_id: noteId, tag_id: tagId }
}

export function templatePayload(id: string, overrides: Payload = {}): Payload {
  return {
    ...clientFields(id),
    title: faker.lorem.words(3),
    body: faker.lorem.paragraph(),
    ...overrides,
  }
}

interface MutationInput {
  entity: SyncEntity
  id: string
  data: Payload
  baseRevision?: number | null
  op?: SyncOp
}

/**
 * One pushed mutation with a fresh `mutation_id`.
 */
export function mutation({
  entity,
  id,
  data,
  baseRevision = 0,
  op = 'upsert',
}: MutationInput): SyncMutation {
  return { mutation_id: uuidv7(), entity, op, id, base_revision: baseRevision, data }
}

export function pushAs(client: ApiClient, user: User, mutations: SyncMutation[]) {
  return client.post('/api/sync/push').json({ mutations }).loginAs(user)
}

export function pullAs(
  client: ApiClient,
  user: User,
  query: { since?: number; limit?: number } = {}
) {
  return client.get('/api/sync/pull').qs(query).loginAs(user)
}

/**
 * Inserts many notes of one owner in a single statement, each with its own
 * `sync_seq`: the per-row factory path is too slow for volume tests.
 */
export async function insertManyNotes(
  owner: User,
  notebookId: string,
  count: number
): Promise<void> {
  const notes = await NoteFactory.merge({ userId: owner.id, notebookId }).makeMany(count)
  const seqs = await db.rawQuery<{ rows: Array<{ seq: number }> }>(
    `SELECT nextval('sync_seq') AS seq FROM generate_series(1, ?)`,
    [count]
  )
  const now = new Date()
  const columnOf = (attribute: string) => Note.$keys.attributesToColumns.get(attribute) ?? attribute
  const rows = notes.map((note, index) => ({
    ...Object.fromEntries(
      Object.entries(note.$attributes).map(([key, value]) => [columnOf(key), value])
    ),
    sync_seq: seqs.rows[index]!.seq,
    created_at: now,
    updated_at: now,
  }))
  await db.table(Note.table).multiInsert(rows)
}

/**
 * Counts rows of a table for one user, for "nothing stored" assertions.
 */
export async function countRows(table: string, userId: string): Promise<number> {
  const result = await db.from(table).where('user_id', userId).count('* as total')
  return Number(result[0].total)
}

/**
 * Attributes a saved synced row always has, for transformer specs that
 * build models with `factory.make()` (no database round-trip).
 */
export function savedSyncedAttributes(userId: string = uuidv7()) {
  const now = DateTime.fromISO('2026-03-04T05:06:07.089Z', { zone: 'utc' })
  return { userId, syncSeq: 77, createdAt: now, updatedAt: now.plus({ hours: 1 }), deletedAt: null }
}
