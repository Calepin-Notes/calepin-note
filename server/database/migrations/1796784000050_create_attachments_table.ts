import { BaseSchema } from '@adonisjs/lucid/schema'
import {
  attachmentMimeTypes,
  maxAttachmentBytes,
  maxAttachmentFilenameLength,
} from '@calepin/shared'

/**
 * Attachment metadata (SPEC §5, phase 9): images pasted in a note. A synced
 * row like the others (revision, `sync_seq`, tombstone) but written by the
 * server only, when the file is uploaded; the bytes live on disk under
 * `<ATTACHMENTS_DIR>/<user_id>/<id>`. The MIME CHECK is generated from
 * `attachmentMimeTypes`.
 */
export default class extends BaseSchema {
  protected tableName = 'attachments'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.uuid('note_id').notNullable().references('id').inTable('notes').onDelete('CASCADE')
      table.string('filename', maxAttachmentFilenameLength).notNullable()
      table.string('mime_type', 32).notNullable()
      table.integer('size_bytes').notNullable()
      table.string('sha256', 64).notNullable()
      table.integer('revision').notNullable()
      table.bigInteger('sync_seq').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.unique(['user_id', 'sync_seq'])
      table.index(['note_id'])
    })
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_mime_type_check" CHECK (mime_type IN (${attachmentMimeTypes.map((mime) => `'${mime}'`).join(',')}))`
    )
    this.schema.raw(
      `ALTER TABLE "${this.tableName}" ADD CONSTRAINT "${this.tableName}_size_bytes_check" CHECK (size_bytes BETWEEN 1 AND ${maxAttachmentBytes})`
    )
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
