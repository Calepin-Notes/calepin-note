import Dexie, { type EntityTable, type Table } from 'dexie'
import type {
  AgentActivity,
  AssistantPrompt,
  Attachment,
  Note,
  NoteTag,
  Notebook,
  SharedNote,
  SyncEntity,
  SyncMutation,
  SyncRejectionReason,
  Tag,
  TaskCheck,
  Template,
} from '@calepin/shared'
import { localDatabaseName } from '@/helpers/local_database'
import { noteSummary, type NoteSummary } from '@/helpers/note_summary'
import { toOutboxEntryV2 } from '@/helpers/outbox'
import type { TaskLogEntry } from '@/helpers/task_log'
import { noteSummariesMiddleware } from './note_summaries'

/**
 * Pending local write of one entity, pushed in `seq` order by the sync
 * engine. `payload` is set when the engine freezes the mutation to send;
 * a frozen payload is re-sent as-is until the server answers (idempotence).
 */
export interface OutboxEntry {
  seq?: number
  entity: SyncEntity
  id: string
  mutation_id: string
  payload?: SyncMutation
  /**
   * Position of a frozen payload in the batch that froze it (increasing
   * across batches): a cut push is re-sent in the same order, so a new
   * entity is still created before what references it.
   */
  send_order?: number
  /**
   * Notes only: the tasks this write checked (`helpers/task_log`). Absent
   * from the entries queued before the app kept it.
   */
  task_log?: TaskLogEntry[]
}

/** Last server version known for an entity: the base of three-way merges. */
export interface BaseEntry {
  entity: SyncEntity
  id: string
  record: Record<string, unknown>
}

/** Sync cursor and other small key/value state. */
export interface SyncStateEntry {
  key: string
  value: unknown
}

/**
 * Note whose local version was kept as a copy after a sync conflict
 * (SPEC §6). Removed when the user marks it resolved.
 */
export interface ConflictEntry {
  id: string
  entity: 'notes'
  /** The original note (the server version). */
  entity_id: string
  /** The conflict copy holding the local version. */
  copy_id: string
  created_at: string
}

/**
 * Entity the server refused to create (`rejected` with no server version):
 * it exists on this device only. Shown in the sync indicator until it is
 * accepted by a later push or deleted locally (docs/sync-protocol.md
 * "Résultats de poussée").
 */
export interface SyncFailureEntry {
  entity: SyncEntity
  id: string
  /** Server reason, or `request` when the request itself kept failing. */
  reason: SyncRejectionReason | 'request'
  created_at: string
}

/** Where the file of a local attachment stands (docs/sync-protocol.md, pièces jointes). */
export type AttachmentUploadState = 'pending' | 'uploaded' | 'failed'

/**
 * Attachment metadata as stored on the device: the pulled row, or the one
 * created here (`revision` 0 until the server answers). Never in the
 * outbox: the file travels through the upload queue.
 */
export interface LocalAttachment extends Attachment {
  upload_state: AttachmentUploadState
}

/** Bytes of an attachment, cached on the device (created here or downloaded on first display). */
export interface AttachmentBlob {
  id: string
  blob: Blob
}

/** An attachment deleted on this device whose `DELETE` is still to be sent. */
export interface AttachmentDeletion {
  id: string
}

/**
 * Lines of a file on GitHub shown as a snippet in the preview (SPEC §8.3),
 * cached so they show offline. Device-local: never synced, never in the
 * outbox. `key` is `githubSnippetKey` of the link.
 */
export interface GithubSnippetRow {
  key: string
  code: string
  start_line: number
  /** Last line actually kept (the file may be shorter, the range may be cut). */
  end_line: number
  truncated: boolean
  fetched_at: string
  /** Last time the preview showed it (to the hour): the cache keeps the latest. */
  used_at: string
}

/**
 * Local database of one user (SPEC §5). Everything the UI shows is read
 * from here, so the app works without the server.
 */
export class LocalDatabase extends Dexie {
  notebooks!: EntityTable<Notebook, 'id'>
  notes!: EntityTable<Note, 'id'>
  /** Local projection of `notes` without bodies, for the note list (never pushed). */
  note_summaries!: EntityTable<NoteSummary, 'id'>
  tags!: EntityTable<Tag, 'id'>
  note_tags!: EntityTable<NoteTag, 'id'>
  templates!: EntityTable<Template, 'id'>
  assistant_prompts!: EntityTable<AssistantPrompt, 'id'>
  outbox!: EntityTable<OutboxEntry, 'seq'>
  bases!: Table<BaseEntry, [SyncEntity, string]>
  sync_state!: EntityTable<SyncStateEntry, 'key'>
  conflicts!: EntityTable<ConflictEntry, 'id'>
  sync_failures!: Table<SyncFailureEntry, [SyncEntity, string]>
  agent_activity!: EntityTable<AgentActivity, 'id'>
  attachments!: EntityTable<LocalAttachment, 'id'>
  attachment_blobs!: EntityTable<AttachmentBlob, 'id'>
  attachment_deletions!: EntityTable<AttachmentDeletion, 'id'>
  github_snippets!: EntityTable<GithubSnippetRow, 'key'>
  /** Tasks checked per revision, as answered by the server (activity statistics cache). */
  task_checks!: EntityTable<TaskCheck, 'id'>
  /** Public links of notes (SPEC §8.8): written by the server, pulled, never in the outbox. */
  shared_notes!: EntityTable<SharedNote, 'id'>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      notebooks: 'id, parent_id',
      notes: 'id, notebook_id, updated_at',
      tags: 'id',
      note_tags: 'id, note_id, tag_id',
      templates: 'id',
      outbox: '++seq, mutation_id, id',
      sync_state: 'key',
      conflicts: 'id, entity_id',
    })
    // v2 (phase 4): outbox entries reference the entity instead of carrying
    // a full mutation; they were never sent, so nothing is frozen yet.
    this.version(2)
      .stores({
        outbox: '++seq, [entity+id]',
        bases: '[entity+id]',
        conflicts: 'id, entity_id, copy_id',
      })
      .upgrade((tx) =>
        tx
          .table('outbox')
          .toCollection()
          .modify((entry: Record<string, unknown>, ref: { value: unknown }) => {
            ref.value = toOutboxEntryV2(entry)
          })
      )
    // v3: entities the server refused to create, surfaced in the indicator.
    this.version(3).stores({ sync_failures: '[entity+id]' })
    // v4 (phase 7): agent activity, pulled from the server, never pushed.
    this.version(4).stores({ agent_activity: 'id, created_at' })
    // v5 (phase 8): note summaries (no body) for the note list, filled from
    // the stored notes, then kept in step by `noteSummariesMiddleware`.
    this.version(5)
      .stores({ note_summaries: 'id' })
      .upgrade(async (tx) => {
        const notes: Note[] = await tx.table('notes').toArray()
        await tx.table('note_summaries').bulkPut(notes.map(noteSummary))
      })
    // v6 (phase 9): attachment metadata (pulled), their cached files and the
    // deletions still to send. None of them goes through the outbox.
    this.version(6).stores({
      attachments: 'id, note_id, upload_state',
      attachment_blobs: 'id',
      attachment_deletions: 'id',
    })
    // v7 (phase 10): GitHub code snippets fetched for the preview, cached on
    // the device only (never pushed), pruned by `fetched_at`.
    this.version(7).stores({ github_snippets: 'key, fetched_at' })
    // v8 (phase 10): tasks checked per revision, fetched for the activity
    // statistics and cached on the device only (never pushed), pruned by `at`.
    this.version(8).stores({ task_checks: 'id, at' })
    // v9 (issue #140): public links of notes, pulled from the server (never
    // pushed). The table starts empty: the sync engine pulls again from 0 once
    // (`ensurePullBackfill`) to receive the links created before this version.
    this.version(9).stores({ shared_notes: 'id, note_id' })
    // v10 (issue #237): templates copied from the gallery keep its entry's
    // key; the templates stored before are the user's own.
    this.version(10)
      .stores({})
      .upgrade((tx) =>
        tx
          .table('templates')
          .toCollection()
          .modify((template: Record<string, unknown>) => {
            template.catalog_key ??= null
          })
      )
    // v11 (issue #122): GitHub snippets are pruned by last use, not by the
    // date they were fetched. The garbled text of binary files, which used to
    // be cached as code, is dropped.
    this.version(11)
      .stores({ github_snippets: 'key, used_at' })
      .upgrade(async (tx) => {
        const snippets = tx.table<GithubSnippetRow>('github_snippets')
        await snippets.filter(({ code }) => /[\0\uFFFD]/.test(code)).delete()
        await snippets.toCollection().modify((row) => {
          row.used_at = row.fetched_at
        })
      })
    // v12 (issue #134): the user's prompts for the AI assistant, synced like
    // templates. The table starts empty: the sync engine pulls again from 0
    // once (`ensurePullBackfill`), and the prompts kept in the device's
    // storage until then are added by `useAssistantPromptsStore`.
    this.version(12).stores({ assistant_prompts: 'id' })
    this.use(noteSummariesMiddleware)
  }

  /** Database of a signed-in user (named after their id, SPEC §5). */
  static forUser(userId: string): LocalDatabase {
    return new LocalDatabase(localDatabaseName(userId))
  }
}
