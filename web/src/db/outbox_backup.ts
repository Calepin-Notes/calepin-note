import { liveQuery, type Subscription } from 'dexie'
import { syncEntities, type SyncEntity, type SyncedEntityBase } from '@calepin/shared'
import { entityKey } from '@/helpers/outbox'
import type { OutboxBackup } from '@/helpers/native_outbox_backup'
import type {
  AttachmentDeletion,
  BaseEntry,
  LocalAttachment,
  LocalDatabase,
  OutboxEntry,
  SyncFailureEntry,
} from './database'

/** Format of the file; one of another version is not read. */
const BACKUP_VERSION = 1

/** What exists on this device only: the queue, and what the server refused to create. */
interface Backup {
  version: typeof BACKUP_VERSION
  entries: OutboxEntry[]
  failures: SyncFailureEntry[]
  records: { entity: SyncEntity; record: SyncedEntityBase }[]
  /** Server versions the edits started from: without them, no three-way merge. */
  bases: BaseEntry[]
  /** Images the server does not have, waiting or refused; each has a file of its own (issue #518). */
  attachments: LocalAttachment[]
  /** Images to delete on the server. */
  deletions: AttachmentDeletion[]
}

function backupTables(db: LocalDatabase) {
  return [
    ...syncEntities.map((entity) => db.table(entity)),
    db.outbox,
    db.bases,
    db.sync_failures,
    db.sync_state,
    db.attachments,
    db.attachment_deletions,
  ]
}

/** The text to keep for the changes not sent yet; `null` when there are none. */
export async function snapshotOutbox(db: LocalDatabase): Promise<string | null> {
  const backup = await readBackup(db)
  return backup && JSON.stringify(backup)
}

function readBackup(db: LocalDatabase): Promise<Backup | null> {
  return db.transaction('r', backupTables(db), async () => {
    const entries = await db.outbox.orderBy('seq').toArray()
    const failures = await db.sync_failures.toArray()
    const attachments = await db.attachments.where('upload_state').anyOf('pending', 'failed').toArray()
    const deletions = await db.attachment_deletions.toArray()
    if ([entries, failures, attachments, deletions].every((rows) => rows.length === 0)) return null
    const pending = new Map(
      [...entries, ...failures].map(({ entity, id }) => [entityKey(entity, id), { entity, id }] as const)
    )
    const records: Backup['records'] = []
    for (const [entity, items] of Map.groupBy(pending.values(), (item) => item.entity)) {
      const rows = await db.table<SyncedEntityBase, string>(entity).bulkGet(items.map((item) => item.id))
      records.push(...rows.flatMap((record) => (record ? [{ entity, record }] : [])))
    }
    const bases = await db.bases.bulkGet(
      [...pending.values()].map(({ entity, id }): [SyncEntity, string] => [entity, id])
    )
    return {
      version: BACKUP_VERSION,
      entries,
      failures,
      records,
      bases: bases.filter((base) => base !== undefined),
      attachments,
      deletions,
    }
  })
}

function parseBackup(raw: string): Backup {
  const backup = JSON.parse(raw) as Partial<Backup> | null
  const complete =
    backup?.version === BACKUP_VERSION &&
    [backup.entries, backup.failures, backup.records, backup.bases].every(Array.isArray)
  if (!complete) throw new Error('Unusable copy of the outbox')
  // A file written before the images were kept has neither list.
  return { attachments: [], deletions: [], ...backup } as Backup
}

/** `sync_state` key of a database the file follows; an erased one has lost it. */
const FOLLOWED = 'outbox_backup_followed'

async function isFollowed(db: LocalDatabase): Promise<boolean> {
  return (await db.sync_state.get(FOLLOWED)) !== undefined
}

/** Bytes of a saved image, `null` when it has no file. */
type LoadImage = (id: string) => Promise<ArrayBuffer | null>

/**
 * Puts the saved images back, one at a time: many photos together could
 * exceed the memory of a phone. Cut halfway, the next opening does the rest.
 * An image without a file is left out: it cannot be sent any more.
 */
async function restoreImages(db: LocalDatabase, rows: LocalAttachment[], load: LoadImage): Promise<void> {
  for (const row of rows) {
    if (await db.attachments.get(row.id)) continue
    const bytes = await load(row.id).catch(() => null)
    if (!bytes) continue
    await db.transaction('rw', db.attachments, db.attachment_blobs, async () => {
      await db.attachment_blobs.put({ id: row.id, blob: new Blob([bytes], { type: row.mime_type }) })
      await db.attachments.put(row)
    })
  }
}

/**
 * Puts the saved changes (`raw`, `null` when there are none) back in a
 * database the file does not follow yet: new, or erased by the system. A
 * followed one is ahead of the file and is left as it is. The entries keep
 * their mutation ids, so a change the server had already received is not
 * applied twice. An entity written again since the database was erased keeps
 * its new version. Returns whether it restored them; throws when the file
 * cannot be used.
 */
export async function restoreOutbox(
  db: LocalDatabase,
  raw: string | null,
  loadImage: LoadImage = () => Promise.resolve(null)
): Promise<boolean> {
  const backup = raw === null ? null : parseBackup(raw)
  // Before the mark: an app ended meanwhile starts again from the file.
  if (backup && !(await isFollowed(db))) await restoreImages(db, backup.attachments, loadImage)
  return db.transaction('rw', backupTables(db), async () => {
    if (await isFollowed(db)) return false
    await db.sync_state.put({ key: FOLLOWED, value: true })
    if (!backup) return false
    const written = new Set((await db.outbox.toArray()).map(({ entity, id }) => entityKey(entity, id)))
    const kept = ({ entity, id }: { entity: SyncEntity; id: string }) => !written.has(entityKey(entity, id))
    const records = backup.records.filter(({ entity, record }) => kept({ entity, id: record.id }))
    for (const [entity, items] of Map.groupBy(records, (item) => item.entity)) {
      await db.table(entity).bulkPut(items.map((item) => item.record))
    }
    await db.bases.bulkPut(backup.bases.filter(kept))
    await db.sync_failures.bulkPut(backup.failures.filter(kept))
    // New `seq`s, in the same order: the old ones may be taken.
    const entries = backup.entries.filter(kept)
    for (const entry of entries) delete entry.seq
    await db.outbox.bulkAdd(entries)
    await db.attachment_deletions.bulkPut(backup.deletions)
    return true
  })
}

/** Marks a database whose file could not be used as followed from now on. */
async function follow(db: LocalDatabase): Promise<void> {
  await db.sync_state.put({ key: FOLLOWED, value: true })
}

/**
 * Saves the changes not sent yet each time they change, one save at a time:
 * the states met during a save are skipped, only the last one is written.
 */
export class OutboxKeeper {
  private readonly subscription: Subscription
  private next: Backup | null | undefined
  /** Images that have a file; `null` until the app told which. */
  private savedImages: Set<string> | null = null
  private saving: Promise<void> | null = null

  /** `mayClear`: false leaves a file that could not be read until there is something new to keep. */
  constructor(
    private readonly db: LocalDatabase,
    private readonly userId: string,
    private readonly backup: OutboxBackup,
    private mayClear: boolean
  ) {
    const snapshot = () =>
      db.transaction('r', backupTables(db), async () => ((await isFollowed(db)) ? readBackup(db) : undefined))
    this.subscription = liveQuery(snapshot).subscribe({
      // Erased while the app runs, and opened again empty: the file holds
      // what was lost, it is put back at the next opening.
      next: (value) => (value === undefined ? undefined : this.keep(value)),
      // The database was closed or erased: the file stays as it is.
      error: () => undefined,
    })
  }

  private keep(value: Backup | null): void {
    if (value === null && !this.mayClear) return
    this.mayClear = true
    this.next = value
    this.saving ??= this.saveAll().finally(() => (this.saving = null))
  }

  private async saveAll(): Promise<void> {
    while (this.next !== undefined) {
      const value = this.next
      this.next = undefined
      // A failed save leaves the previous copy; the next change saves again.
      await (value === null ? this.clear() : this.save(value)).catch(() => undefined)
    }
  }

  private async clear(): Promise<void> {
    this.savedImages = null
    await this.backup.clear(this.userId)
  }

  /** The text first: it is small, and a photo must not delay it. */
  private async save(value: Backup): Promise<void> {
    await this.backup.save(this.userId, JSON.stringify(value))
    const ids = value.attachments.map((row) => row.id)
    if (!this.savedImages || [...this.savedImages].some((id) => !ids.includes(id))) {
      this.savedImages = new Set(await this.backup.pruneImages(this.userId, ids))
    }
    for (const id of ids) {
      if (this.savedImages.has(id)) continue
      await this.saveImage(id).catch(() => undefined)
      // Something changed meanwhile: it comes first, the other images follow.
      if (this.next !== undefined) return
    }
  }

  private async saveImage(id: string): Promise<void> {
    const file = await this.db.attachment_blobs.get(id)
    if (!file) return
    await this.backup.saveImage(this.userId, id, new Uint8Array(await file.blob.arrayBuffer()))
    this.savedImages?.add(id)
  }

  /** Stops following the database, and waits for the save under way. */
  async stop(): Promise<void> {
    this.subscription.unsubscribe()
    await this.saving
  }
}

/** Brings back what the system erased, then keeps the file in step with the queue. */
export async function keepOutbox(
  db: LocalDatabase,
  userId: string,
  backup: OutboxBackup
): Promise<OutboxKeeper> {
  let readable = true
  try {
    await restoreOutbox(db, await backup.load(userId), (id) => backup.loadImage(userId, id))
  } catch {
    readable = false
    await follow(db)
  }
  return new OutboxKeeper(db, userId, backup, readable)
}
