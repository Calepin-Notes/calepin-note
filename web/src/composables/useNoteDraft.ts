import { onScopeDispose, ref, watch, type Ref } from 'vue'
import type { Note } from '@calepin/shared'
import {
  draftBaseOf,
  draftGuard,
  isOwnContent,
  rebaseDraft,
  type DraftBase,
  type DraftChanges,
  type DraftFields,
  type DraftGuard,
} from '@/helpers/draft_sync'

export type NoteDraftChanges = DraftChanges

/**
 * Stores a draft unless `guard` shows the note was replaced meanwhile
 * (`isStaleDraft`); resolves to whether it was stored.
 */
export type DraftSave = (id: string, changes: NoteDraftChanges, guard: DraftGuard) => Promise<boolean>

/** Keeps the draft as typed in a conflict copy of the note `id`. */
export type DraftKeepCopy = (id: string, draft: DraftFields) => Promise<void>

export interface NoteDraftOptions {
  /** Typing pause before a save (ms). */
  delay?: number
  /** Called when unsaved edits clash with a new server version, or can no longer be saved. */
  keepCopy?: DraftKeepCopy
}

interface SaveJob {
  id: string
  changes: NoteDraftChanges
  /** Base when the save was asked; used if another note is open by then. */
  base: DraftBase
  /** The whole draft as typed, kept in a copy when the save comes back refused too late. */
  typed: DraftFields
  generation: number
}

/**
 * Local copy of the open note's title and body, saved to Dexie at each
 * typing pause (SPEC §8.2), when another note is opened, when the page is
 * hidden or closed, and on unmount. Saves run one at a time.
 *
 * Stored changes are applied when nothing is pending. While edits are
 * pending, a write from another tab (same revision) is ignored, so an older
 * stored value never overwrites what the user typed; a server version
 * (pull, conflict, restore: the revision changed) is merged under the
 * edits, the stored version winning where they clash, and a save that
 * would overwrite it is refused (`isStaleDraft`). When they clash, the
 * draft as typed is handed to `keepCopy` (a conflict copy): nothing typed
 * is lost (SPEC §6). So are edits whose save is refused once another note is
 * open or the editor is closed: no draft is left to take them back.
 */
export function useNoteDraft(note: Ref<Note | null>, save: DraftSave, options: NoteDraftOptions = {}) {
  const { delay = 400, keepCopy } = options
  const title = ref('')
  const body = ref('')
  let base: DraftBase | null = null
  /** Bumped whenever the draft is reloaded or rebased onto another version. */
  let generation = 0
  let pending: { id: string; changes: NoteDraftChanges } | null = null
  let inFlight: SaveJob | null = null
  let queue: Promise<void> = Promise.resolve()
  /** Saves queued or running. */
  let queued = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  /** No edit waits for a save, and no save is running. */
  const saved = ref(true)

  function refreshSaved(): void {
    saved.value = pending === null && queued === 0
  }

  function schedule(): void {
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), delay)
  }

  function load(next: Note | null): void {
    title.value = next?.title ?? ''
    body.value = next?.body ?? ''
    base = next ? draftBaseOf(next) : null
    generation += 1
  }

  function rebase(next: Note, current: DraftBase): void {
    const typed = { title: title.value, body: body.value }
    const rebased = rebaseDraft(current, typed, next)
    // The copy is written in the background; a failure there is the store's to report.
    if (rebased.clashed) void keepCopy?.(next.id, typed).catch(() => undefined)
    title.value = rebased.title
    body.value = rebased.body
    base = draftBaseOf(next)
    generation += 1
    pending = rebased.changes ? { id: next.id, changes: rebased.changes } : null
    if (pending) schedule()
    else clearTimeout(timer)
    refreshSaved()
  }

  /** A new stored version of the open note. */
  function reconcile(next: Note): void {
    if (!base || (!pending && !inFlight)) return load(next)
    if (next.revision === base.revision) return
    if (isOwnContent(next, base, inFlight?.changes ?? null)) {
      base = { ...base, revision: next.revision }
      return
    }
    rebase(next, base)
  }

  /** After a save: the new base, or the edits back in the draft when refused. */
  function settle(job: SaveJob, stored: boolean): void {
    if (!stored && (disposed || job.id !== note.value?.id)) {
      void keepCopy?.(job.id, job.typed).catch(() => undefined)
      return
    }
    // Another note opened, or the draft was reloaded or rebased meanwhile.
    if (!base || job.generation !== generation) return
    if (stored) {
      base = { ...base, ...job.changes }
      return
    }
    pending = { id: job.id, changes: { ...job.changes, ...pending?.changes } }
    schedule()
    refreshSaved()
  }

  async function run(job: SaveJob): Promise<void> {
    const current = base && job.generation === generation ? base : job.base
    inFlight = job
    let stored = false
    try {
      stored = await save(job.id, job.changes, draftGuard(current, job.changes))
    } finally {
      inFlight = null
      queued -= 1
    }
    settle(job, stored)
    refreshSaved()
  }

  function flush(): Promise<void> {
    clearTimeout(timer)
    const current = pending
    pending = null
    if (!current || !base) return queue
    const running = inFlight?.id === current.id ? inFlight.changes : null
    const typed = { title: base.title, body: base.body, ...running, ...current.changes }
    const job: SaveJob = { ...current, base, typed, generation }
    queued += 1
    queue = queue.then(() => run(job))
    return queue
  }

  function edit(changes: NoteDraftChanges): void {
    if (!note.value) return
    if (changes.title !== undefined) title.value = changes.title
    if (changes.body !== undefined) body.value = changes.body
    // Another note was opened and the switch watcher has not run yet: the
    // previous note's edits are saved on their own, never merged into this one.
    if (pending && pending.id !== note.value.id) void flush()
    pending = { id: note.value.id, changes: { ...pending?.changes, ...changes } }
    saved.value = false
    schedule()
  }

  watch(
    note,
    (next, previous) => {
      const switched = next?.id !== previous?.id
      if (previous && switched) void flush()
      if (switched || !next) return load(next)
      reconcile(next)
    },
    { immediate: true }
  )

  /** The tab may be closed right after a keystroke: save at once. */
  function onHidden(): void {
    if (document.visibilityState === 'hidden') void flush()
  }
  function onPageHide(): void {
    void flush()
  }
  document.addEventListener('visibilitychange', onHidden)
  window.addEventListener('pagehide', onPageHide)
  onScopeDispose(() => {
    document.removeEventListener('visibilitychange', onHidden)
    window.removeEventListener('pagehide', onPageHide)
    disposed = true
    void flush()
  }, true)

  return { title, body, saved, edit, flush }
}
