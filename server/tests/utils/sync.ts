import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import { faker } from '@faker-js/faker'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import { rateLimitWindow } from '#start/limiter'
import { syncLockNamespace } from '#services/entity_write_service'
import type { ApiClient } from '@japa/api-client'
import {
  expectedUserHeader,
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
    catalog_key: null,
    ...overrides,
  }
}

export function assistantPromptPayload(id: string, overrides: Payload = {}): Payload {
  return {
    ...clientFields(id),
    name: faker.lorem.words(2),
    instruction: faker.lorem.sentence(),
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
  return client
    .post('/api/sync/push')
    .json({ mutations })
    .loginAs(user)
    .header(expectedUserHeader, user.id)
}

export function pullAs(
  client: ApiClient,
  user: User,
  query: {
    since?: number
    limit?: number
    include_activity?: boolean
    include_attachments?: boolean
    include_shares?: boolean
    include_assistant_prompts?: boolean
  } = {}
) {
  return client.get('/api/sync/pull').qs(query).loginAs(user).header(expectedUserHeader, user.id)
}

/** `GET /api/notes/:id/revisions` as a signed-in client holding `user`'s data. */
export function listRevisionsAs(client: ApiClient, user: User, noteId: string) {
  return client
    .get(`/api/notes/${noteId}/revisions`)
    .loginAs(user)
    .header(expectedUserHeader, user.id)
}

/** `GET /api/notes/:id/revisions/:revisionId`. */
export function showRevisionAs(
  client: ApiClient,
  user: User,
  ids: { noteId: string; revisionId: string }
) {
  return client
    .get(`/api/notes/${ids.noteId}/revisions/${ids.revisionId}`)
    .loginAs(user)
    .header(expectedUserHeader, user.id)
}

/** `POST /api/notes/:id/revisions/:revisionId/restore`. */
export function restoreRevisionAs(
  client: ApiClient,
  user: User,
  ids: { noteId: string; revisionId: string }
) {
  return client
    .post(`/api/notes/${ids.noteId}/revisions/${ids.revisionId}/restore`)
    .loginAs(user)
    .header(expectedUserHeader, user.id)
}

/**
 * Addresses the test HTTP client may be seen from (`request.ip()`):
 * `localhost` resolves to IPv4 or IPv6 depending on the machine (IPv6 on CI).
 */
export const testClientIps = ['127.0.0.1', '::1', '::ffff:127.0.0.1'] as const

/** Exhausts a per-IP limiter for every address the test client may use. */
export async function exhaustLimiterForTestClient(input: { name: string; limit: number }) {
  await Promise.all(testClientIps.map((ip) => exhaustLimiter({ ...input, key: `ip:${ip}` })))
}

/**
 * Marks a rate limiter as exhausted for one key, as if `limit` requests had
 * just been made: the next request through it answers 429. Same options as
 * the limiter definition, so the same store is used.
 */
export async function exhaustLimiter(input: {
  name: string
  key: string
  limit: number
  duration?: string
}) {
  const duration = input.duration ?? rateLimitWindow
  await limiter
    .use({ requests: input.limit, duration })
    .set(`${input.name}_${input.key}`, input.limit, duration)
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

/**
 * Resolves once a transaction waits on a per-user sync advisory lock
 * (another connection holds it), polling `pg_locks`; fails after
 * `timeoutMs`.
 */
export async function waitForSyncLockWaiter(timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const waiting = await db
      .from('pg_locks')
      .where('locktype', 'advisory')
      .where('classid', syncLockNamespace)
      .where('granted', false)
      .count('* as total')
    if (Number(waiting[0].total) > 0) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('No transaction is waiting on the sync advisory lock')
}
