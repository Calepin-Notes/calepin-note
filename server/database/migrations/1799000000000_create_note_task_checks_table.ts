import { BaseSchema } from '@adonisjs/lucid/schema'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  activityHistoryDays,
  appRevisionAuthor,
  countNewlyCheckedTasks,
  type Uuid,
} from '@calepin/shared'

/** A revision written by the user in the apps, next to the previous body of its note. */
interface HistoryRow {
  id: Uuid
  user_id: Uuid
  note_id: Uuid
  body: string
  previous_body: string
  created_at: Date
}

const batchSize = 500
/** Before every revision id: where the first batch starts. */
const lowestUuid: Uuid = '00000000-0000-0000-0000-000000000000'

/**
 * Tasks checked by the user (SPEC §8.4, issue #119), dated by the device.
 * They were derived from `note_revisions` until now, hence dated by the
 * push: the revisions still kept are converted, under their own id, so that
 * the devices recognise the entries they already hold. The index those
 * reads needed goes away with them.
 */
export default class extends BaseSchema {
  protected tableName = 'note_task_checks'
  protected formerIndex = 'note_revisions_user_id_created_at_id_index'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('users.id').onDelete('CASCADE')
      table.uuid('note_id').notNullable().references('notes.id').onDelete('CASCADE').index()
      table.timestamp('checked_at', { useTz: true }).notNullable()
      table.integer('count').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.index(['user_id', 'created_at', 'id'])
    })
    this.defer((db) => this.convertHistory(db))
    this.schema.alterTable('note_revisions', (table) => {
      table.dropIndex(['user_id', 'created_at', 'id'], this.formerIndex)
    })
  }

  async down() {
    this.schema.alterTable('note_revisions', (table) => {
      table.index(['user_id', 'created_at', 'id'], this.formerIndex)
    })
    this.schema.dropTable(this.tableName)
  }

  /** Batch after batch, by revision id: bodies are never all in memory. */
  async convertHistory(db: QueryClientContract) {
    let after: Uuid = lowestUuid
    for (;;) {
      const rows = await this.historyBatch(db, after)
      const checks = rows.flatMap((row) => {
        const count = countNewlyCheckedTasks(row.previous_body, row.body)
        if (count === 0) return []
        const revision = { id: row.id, user_id: row.user_id, note_id: row.note_id }
        return [{ ...revision, count, checked_at: row.created_at, created_at: row.created_at }]
      })
      if (checks.length > 0) await db.table(this.tableName).multiInsert(checks)
      const last = rows.at(-1)
      if (!last || rows.length < batchSize) return
      after = last.id
    }
  }

  private async historyBatch(db: QueryClientContract, after: Uuid): Promise<HistoryRow[]> {
    const { rows } = await db.rawQuery(
      `SELECT r.id, r.user_id, r.note_id, r.body, r.created_at, previous.body AS previous_body
       FROM note_revisions AS r
       CROSS JOIN LATERAL (
         SELECT p.body FROM note_revisions AS p
         WHERE p.note_id = r.note_id AND p.revision < r.revision
         ORDER BY p.revision DESC
         LIMIT 1
       ) AS previous
       WHERE r.author_kind = :author
         AND r.created_at >= now() - make_interval(days => :days)
         AND r.body ~* '\\[x\\]'
         AND r.id > CAST(:after AS uuid)
       ORDER BY r.id
       LIMIT :size`,
      { author: appRevisionAuthor.kind, days: activityHistoryDays, after, size: batchSize }
    )
    return rows
  }
}
