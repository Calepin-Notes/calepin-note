import type { NoteTag, SyncChange } from '@calepin/shared'
import type { LocalDatabase } from '@/db/database'
import { queueWrites } from '@/db/writes'
import { touch } from '@/helpers/entities'
import { entityKey } from '@/helpers/outbox'
import { liveLinksOf, pendingKeys, syncTables } from './local_store'

/**
 * Tag links of a note deleted on the server and modified here
 * (docs/sync-protocol.md "Liens d'une note remise en état"). The note is
 * pushed again, but its links were deleted with it: those this device had
 * are remembered, then restored once the pull has brought every deletion,
 * of the links and of the tags.
 */
interface RememberedLinks {
  /** The conflict was met: the note is live again. */
  restored: boolean
  linkIds: string[]
}

type Remembered = Record<string, RememberedLinks>

const stateKey = 'note_links_to_restore'

async function readRemembered(db: LocalDatabase): Promise<Remembered> {
  return ((await db.sync_state.get(stateKey))?.value as Remembered | undefined) ?? {}
}

async function storeRemembered(db: LocalDatabase, remembered: Remembered): Promise<void> {
  if (Object.keys(remembered).length === 0) await db.sync_state.delete(stateKey)
  else await db.sync_state.put({ key: stateKey, value: remembered })
}

function withLinks(remembered: Remembered, noteId: string, links: RememberedLinks): Remembered {
  const known = remembered[noteId]
  return {
    ...remembered,
    [noteId]: {
      restored: links.restored || (known?.restored ?? false),
      linkIds: [...new Set([...(known?.linkIds ?? []), ...links.linkIds])],
    },
  }
}

/**
 * The local version of a deleted note wins: its live links are to be
 * restored. Call it inside the transaction applying the push results.
 */
export async function rememberLinksOfRestoredNote(db: LocalDatabase, noteId: string): Promise<void> {
  const linkIds = (await liveLinksOf(db, noteId)).map((link) => link.id)
  await storeRemembered(db, withLinks(await readRemembered(db), noteId, { restored: true, linkIds }))
}

/**
 * A pulled page deletes links of a note with a pending local change: the
 * note may have been deleted with them, which its push will tell. Call it
 * inside the transaction applying the page, before the page is stored.
 */
export async function rememberDeletedLinks(
  db: LocalDatabase,
  changes: readonly SyncChange[],
  pending: ReadonlySet<string>
): Promise<void> {
  const deletedIds = changes
    .filter((change) => change.entity === 'note_tags' && change.data.deleted_at !== null)
    .map((change) => String(change.data.id))
    .filter((id) => !pending.has(entityKey('note_tags', id)))
  if (deletedIds.length === 0) return
  const links = (await db.note_tags.bulkGet(deletedIds)).filter(
    (link): link is NoteTag =>
      link !== undefined && link.deleted_at === null && pending.has(entityKey('notes', link.note_id))
  )
  if (links.length === 0) return
  const remembered = links.reduce(
    (all, link) => withLinks(all, link.note_id, { restored: false, linkIds: [link.id] }),
    await readRemembered(db)
  )
  await storeRemembered(db, remembered)
}

/** Remembered links to bring back: deleted by the server, between a live note and a live tag. */
async function linksToRestore(
  db: LocalDatabase,
  noteId: string,
  linkIds: readonly string[],
  pending: ReadonlySet<string>
): Promise<NoteTag[]> {
  const note = await db.notes.get(noteId)
  if (!note || note.deleted_at !== null) return []
  const tagged = new Set((await liveLinksOf(db, noteId)).map((link) => link.tag_id))
  const links = (await db.note_tags.bulkGet([...linkIds])).filter(
    (link): link is NoteTag =>
      link !== undefined &&
      link.deleted_at !== null &&
      // Removed on this device: the user's choice.
      !pending.has(entityKey('note_tags', link.id)) &&
      !tagged.has(link.tag_id)
  )
  const tags = await db.tags.bulkGet(links.map((link) => link.tag_id))
  return links.filter((_, index) => tags[index]?.deleted_at === null)
}

/**
 * After a complete pull: queues the links of the restored notes again and
 * forgets those of notes whose change is no longer pending. Returns whether
 * something is left to push.
 */
export async function restoreNoteLinks(db: LocalDatabase, now: string): Promise<boolean> {
  return db.transaction('rw', syncTables(db), async () => {
    const remembered = await readRemembered(db)
    if (Object.keys(remembered).length === 0) return false
    const pending = await pendingKeys(db)
    const kept: Remembered = {}
    const restored: NoteTag[] = []
    for (const [noteId, links] of Object.entries(remembered)) {
      if (links.restored) restored.push(...(await linksToRestore(db, noteId, links.linkIds, pending)))
      else if (pending.has(entityKey('notes', noteId))) kept[noteId] = links
    }
    await storeRemembered(db, kept)
    await queueWrites(
      db,
      restored.map((link) => ({ entity: 'note_tags', record: touch(link, { deleted_at: null }, now) }))
    )
    return restored.length > 0
  })
}
