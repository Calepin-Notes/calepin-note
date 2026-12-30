import { ref, shallowRef, type ShallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { Subscription } from 'dexie'
import { liveQuery } from 'dexie'
import type {
  AgentActivity,
  AssistantPrompt,
  Note,
  NoteTag,
  Notebook,
  SharedNote,
  SyncedEntityBase,
  Tag,
  Template,
} from '@calepin/shared'
import type { LocalDatabase } from '@/db/database'
import { closeLocalDatabase, LocalDatabaseOutdatedError, openLocalDatabase } from '@/db/session'
import { runWrite, type WriteTransaction } from '@/db/writes'
import { newId, nowIso } from '@/helpers/clock'
import type { EntityContext } from '@/helpers/entities'
import type { NoteSummary } from '@/helpers/note_summary'

/**
 * Live, in-memory view of the signed-in user's local database. Every other
 * store reads from here and writes through `write`, so the UI always shows
 * what is stored in Dexie (SPEC §2: everything works without the server).
 */
/** Agent tool calls kept in memory for the activity panel. */
export const recentActivityLimit = 200

/** How long a newer version waits for the last edits of this tab before its upgrade (ms). */
export const upgradeGraceMs = 2000

export const useLibraryStore = defineStore('library', () => {
  const userId = ref<string | null>(null)
  const ready = ref(false)
  /**
   * Set when the open database stops working (a live query failed, or
   * another tab deleted it): the shown data is no longer live.
   */
  const failed = ref(false)
  /**
   * A newer version of the app, in another tab, upgrades or has upgraded the
   * database (issue #26): this one no longer touches it, only a reload helps.
   */
  const outdated = ref(false)
  const notebooks = shallowRef<Notebook[]>([])
  /** Notebooks including soft-deleted ones (to place trashed notes). */
  const notebookRows = shallowRef<Notebook[]>([])
  /**
   * Live notes without their bodies (`note_summaries`): saving a draft
   * never reads every body again (SPEC §12). A full note, body included,
   * comes from `observeNote` or a read in `transact`.
   */
  const notes = shallowRef<NoteSummary[]>([])
  const tags = shallowRef<Tag[]>([])
  const noteTags = shallowRef<NoteTag[]>([])
  const templates = shallowRef<Template[]>([])
  /** The user's own prompts for the AI assistant. */
  const assistantPrompts = shallowRef<AssistantPrompt[]>([])
  /** Public links of notes, revoked ones included (the shares store keeps the active ones). */
  const sharedNotes = shallowRef<SharedNote[]>([])
  /** Latest agent tool calls, newest first (`recentActivityLimit` at most). */
  const agentActivity = shallowRef<AgentActivity[]>([])
  let db: LocalDatabase | null = null
  let subscriptions: Subscription[] = []
  /** `observeNote` subscriptions, ended when the database closes. */
  const noteObservers = new Set<Subscription>()
  /** Starts and stops run one after the other, never interleaved. */
  let lifecycle: Promise<void> = Promise.resolve()
  const flushers = new Set<() => Promise<void>>()

  /**
   * Mirrors one table (soft-deleted rows excluded) into a ref; resolves on
   * the first emission. `rows` also receives the unfiltered rows.
   */
  function mirror<T extends SyncedEntityBase>(
    target: ShallowRef<T[]>,
    read: () => Promise<T[]>,
    rows?: ShallowRef<T[]>
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      subscriptions.push(
        liveQuery(read).subscribe({
          next: (all) => {
            target.value = all.filter((row) => row.deleted_at === null)
            if (rows) rows.value = all
            resolve()
          },
          error: (error: unknown) => {
            // After the first emission, rejecting is a no-op: flag it.
            failed.value = true
            reject(error)
          },
        })
      )
    })
  }

  /** Mirrors the latest agent activity (never soft-deleted, newest first). */
  function mirrorActivity(opened: LocalDatabase): Promise<void> {
    return new Promise((resolve, reject) => {
      subscriptions.push(
        liveQuery(() =>
          opened.agent_activity.orderBy('created_at').reverse().limit(recentActivityLimit).toArray()
        ).subscribe({
          next: (rows) => {
            agentActivity.value = rows
            resolve()
          },
          error: (error: unknown) => {
            failed.value = true
            reject(error)
          },
        })
      )
    })
  }

  function enqueue(step: () => Promise<void>): Promise<void> {
    lifecycle = lifecycle.catch(() => undefined).then(step)
    return lifecycle
  }

  /**
   * Opens the user's database and waits for the first emission of every
   * mirror. On failure everything is closed again, so `start` can be retried.
   */
  async function open(id: string): Promise<void> {
    if (userId.value === id && db && ready.value && !failed.value && !outdated.value) return
    await close()
    try {
      const opened = await openLocalDatabase(id)
      db = opened
      userId.value = id
      // Another tab deleting the database (wipe at sign-out) closes it here:
      // the data on screen is no longer live.
      opened.on('versionchange', (event) => {
        if (!event.newVersion) {
          failed.value = true
          return true
        }
        void giveWay(opened)
        // Not Dexie's own handling: it would open the upgraded database again.
        return false
      })
      await Promise.all([
        mirror(notebooks, () => opened.notebooks.toArray(), notebookRows),
        mirror(notes, () => opened.note_summaries.toArray()),
        mirror(tags, () => opened.tags.toArray()),
        mirror(noteTags, () => opened.note_tags.toArray()),
        mirror(templates, () => opened.templates.toArray()),
        mirror(assistantPrompts, () => opened.assistant_prompts.toArray()),
        mirror(sharedNotes, () => opened.shared_notes.toArray()),
        mirrorActivity(opened),
      ])
      ready.value = true
    } catch (error) {
      await close()
      outdated.value = error instanceof LocalDatabaseOutdatedError
      throw error
    }
  }

  /**
   * Lets a newer version upgrade the database: the edits under way are saved
   * in their old shape first, then it is closed for good. The upgrade waits
   * for that, never longer than `upgradeGraceMs`.
   */
  async function giveWay(opened: LocalDatabase): Promise<void> {
    if (outdated.value) return
    const flushed = flushPending().catch(() => undefined)
    outdated.value = true
    await Promise.race([flushed, new Promise((resolve) => setTimeout(resolve, upgradeGraceMs))])
    opened.close()
  }

  /**
   * Saves pending edits registered with `onBeforeStop`. Given up to a newer
   * version, the database takes none: they were saved then (`giveWay`).
   */
  async function flushPending(): Promise<void> {
    if (db && !outdated.value) await Promise.all([...flushers].map((flush) => flush()))
  }

  async function close(): Promise<void> {
    await flushPending()
    for (const subscription of [...subscriptions, ...noteObservers]) subscription.unsubscribe()
    subscriptions = []
    noteObservers.clear()
    closeLocalDatabase()
    db = null
    userId.value = null
    ready.value = false
    failed.value = false
    outdated.value = false
    notebooks.value = []
    notebookRows.value = []
    notes.value = []
    tags.value = []
    noteTags.value = []
    templates.value = []
    assistantPrompts.value = []
    sharedNotes.value = []
    agentActivity.value = []
  }

  function start(id: string): Promise<void> {
    return enqueue(() => open(id))
  }

  /**
   * Saves pending edits (see `onBeforeStop`), then closes the database.
   */
  function stop(): Promise<void> {
    return enqueue(close)
  }

  /**
   * Registers work to finish before the database closes (an unsaved draft);
   * returns the function that unregisters it.
   */
  function onBeforeStop(flush: () => Promise<void>): () => void {
    flushers.add(flush)
    return () => flushers.delete(flush)
  }

  /**
   * Follows one stored note, body included (the open note): `next` gets
   * the row (soft-deleted ones too, `undefined` when missing) now and after
   * each change of that note only. Returns the function that stops it;
   * closing the database stops it too.
   */
  function observeNote(id: string, next: (note: Note | undefined) => void): () => void {
    if (!db) throw new Error('Library is not started')
    const opened = db
    const subscription = liveQuery(() => opened.notes.get(id)).subscribe({
      next,
      error: () => {
        failed.value = true
      },
    })
    noteObservers.add(subscription)
    return () => {
      subscription.unsubscribe()
      noteObservers.delete(subscription)
    }
  }

  /**
   * Reads stored notes, bodies included, outside any write (search index,
   * « [[ » previews); missing ones are left out.
   */
  async function readNotes(ids: readonly string[]): Promise<Note[]> {
    if (!db) return []
    return (await db.notes.bulkGet([...ids])).filter((note) => note !== undefined)
  }

  /**
   * Flags the open database as no longer working, for a failure found
   * outside the mirrors (reads of the search index that keep failing).
   */
  function reportFailure(): void {
    if (db) failed.value = true
  }

  /**
   * Context of a new entity: owner, fresh UUID v7 and current time.
   */
  function newContext(): EntityContext {
    if (!userId.value) throw new Error('Library is not started')
    return { userId: userId.value, id: newId(), now: nowIso() }
  }

  /**
   * Atomic read-modify-write on the local database (see `runWrite`).
   */
  async function transact<T>(work: (tx: WriteTransaction) => Promise<T>): Promise<T> {
    if (!db) throw new Error('Library is not started')
    return runWrite(db, work)
  }

  return {
    userId,
    ready,
    failed,
    outdated,
    notebooks,
    notebookRows,
    notes,
    tags,
    noteTags,
    templates,
    assistantPrompts,
    sharedNotes,
    agentActivity,
    start,
    stop,
    onBeforeStop,
    flushPending,
    observeNote,
    readNotes,
    reportFailure,
    newContext,
    transact,
  }
})
