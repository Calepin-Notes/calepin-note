import { Readable } from 'node:stream'
import { v7 as uuidv7 } from 'uuid'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import emitter from '@adonisjs/core/services/emitter'
import { SessionCollection } from '@adonisjs/session'
import type { TaggedSession } from '@adonisjs/session/types'
import { accountDeletionGraceDays } from '@calepin/shared'
import type User from '#models/user'
import AccessTokenService from '#services/access_token_service'
import AttachmentService from '#services/attachment_service'
import UserTokenService from '#services/user_token_service'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { BillingCustomerFactory } from '#database/factories/billing_customer_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'
import { SyncMutationFactory } from '#database/factories/sync_mutation_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { AssistantPromptFactory } from '#database/factories/assistant_prompt_factory'
import { imageBytes, sha256Of } from '#tests/utils/attachments'

/** A table holding rows of an account, and the column naming the owner. */
export interface OwnedTable {
  table: string
  column: string
}

/**
 * Every table of the schema with a column naming a user: read from the
 * database itself, so that a table added later is checked too.
 */
export async function userOwnedTables(): Promise<OwnedTable[]> {
  const rows: Array<{ table_name: string; column_name: string }> = await db
    .from('information_schema.columns')
    .where('table_schema', 'public')
    .whereIn('column_name', ['user_id', 'tokenable_id'])
    .select('table_name', 'column_name')
  return rows.map((row) => ({ table: row.table_name, column: row.column_name }))
}

/** Rows of the account in each user-owned table, plus its own `users` row. */
export async function rowCountsOf(userId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const { table, column } of await userOwnedTables()) {
    const [row] = await db.from(table).where(column, userId).count('* as total')
    counts[table] = Number(row.total)
  }
  const [own] = await db.from('users').where('id', userId).count('* as total')
  counts.users = Number(own.total)
  return counts
}

/**
 * Fills every user-owned table with rows of the account (notes, notebooks,
 * tags, templates, assistant prompts, history, links, sync results, agent activity, tokens,
 * e-mail links, a customer of the payment provider, a session) and stores one attachment file on disk.
 * Answers the attachment id.
 */
export async function seedAccountData(user: User): Promise<string> {
  const note = await NoteFactory.merge({ userId: user.id }).create()
  await NoteTagFactory.merge({ userId: user.id, noteId: note.id }).create()
  await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id }).create()
  await SharedNoteFactory.merge({ userId: user.id, noteId: note.id }).create()
  await TemplateFactory.merge({ userId: user.id }).create()
  await AssistantPromptFactory.merge({ userId: user.id }).create()
  await SyncMutationFactory.merge({ userId: user.id }).create()
  await AgentActivityFactory.merge({ userId: user.id, noteId: note.id }).create()
  await BillingCustomerFactory.merge({ userId: user.id }).create()
  const tokens = await app.container.make(AccessTokenService)
  await tokens.create(user, { name: `agent ${user.id}`, ability: 'read' })
  const links = await app.container.make(UserTokenService)
  await links.issue(user, 'password_reset')
  await db.table('sessions').insert({
    id: uuidv7(),
    data: '{}',
    user_id: user.id,
    expires_at: DateTime.now().plus({ days: 1 }).toJSDate(),
  })
  const attachments = await app.container.make(AttachmentService)
  const bytes = imageBytes()
  const id = uuidv7()
  await attachments.store(user, {
    id,
    noteId: note.id,
    filename: 'a.png',
    mimeType: 'image/png',
    sha256: sha256Of(bytes),
    stream: Readable.from([bytes]),
    contentLength: bytes.length,
  })
  return id
}

/** Marks the account deleted `days` days ago. */
export async function deletedDaysAgo(user: User, days: number): Promise<void> {
  user.deletedAt = DateTime.now().minus({ days })
  await user.save()
}

/** An account whose grace period ended a day ago. */
export function overdue(user: User): Promise<void> {
  return deletedDaysAgo(user, accountDeletionGraceDays + 1)
}

/**
 * Session collection kept in memory by the test: the session API client of
 * Japa destroys every session once its response is read, so real tagged
 * sessions cannot outlive a request.
 */
export class FakeSessionCollection extends SessionCollection {
  readonly tags = new Map<string, string>()
  readonly destroyed: string[] = []

  constructor() {
    super({} as never)
  }

  override supportsTagging(): boolean {
    return true
  }

  override async tag(sessionId: string, userId: string): Promise<void> {
    this.tags.set(sessionId, userId)
  }

  override async tagged(userId: string): Promise<TaggedSession[]> {
    return [...this.tags].filter(([, owner]) => owner === userId).map(([id]) => ({ id, data: {} }))
  }

  override async destroy(sessionId: string): Promise<void> {
    this.destroyed.push(sessionId)
    this.tags.delete(sessionId)
  }
}

/**
 * Ids of the sessions tagged with the user each time a session is
 * committed during `action`: read when the store still holds them.
 */
export async function taggedSessionsDuring(
  userId: string,
  action: () => Promise<unknown>
): Promise<string[][]> {
  const sessions = await app.container.make(SessionCollection)
  const seen: string[][] = []
  const off = emitter.on('session:committed', async () => {
    const tagged = await sessions.tagged(userId)
    seen.push(tagged.map((session) => session.id))
  })
  try {
    await action()
  } finally {
    off()
  }
  return seen
}
