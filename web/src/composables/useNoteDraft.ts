import { onScopeDispose, ref, watch, type Ref } from 'vue'
import type { Note } from '@calepin/shared'
import {
  draftBaseOf,
  draftGuard,
  isOwnContent,
  rebaseDraft,
  type DraftBase,
  type DraftChanges,
  type DraftGuard,
} from '@/helpers/draft_sync'

export type NoteDraftChanges = DraftChanges

/**
 * Stores a draft unless `guard` shows the note was replaced meanwhile
 * (`isStaleDraft`); resolves to whether it was stored.
 */
export type DraftSave = (id: string, changes: NoteDraftChanges, guard: DraftGuard) => Promise<boolean>

interface SaveJob {
  id: string
  changes: NoteDraftChanges
  /** Base when the save was asked; used if another note is open by then. */
  base: DraftBase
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
 * would overwrite it is refused (`isStaleDraft`).
 */
export function useNoteDraft(note: Ref<Note | null>, save: DraftSave, delay = 400) {
  const title = ref('')
  const body = ref('')
  let base: DraftBase | null = null
  /** Bumped whenever the draft is reloaded or rebased onto another version. */
  let generation = 0
  let pending: { id: string; changes: NoteDraftChanges } | null = null
  let inFlight: SaveJob | null = null
  let queue: Promise<void> = Promise.resolve()
  let timer: ReturnType<typeof setTimeout> | undefined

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
    const rebased = rebaseDraft(current, { title: title.value, body: body.value }, next)
    title.value = rebased.title
    body.value = rebased.body
    base = draftBaseOf(next)
    generation += 1
    pending = rebased.changes ? { id: next.id, changes: rebased.changes } : null
    if (pending) schedule()
    else clearTimeout(timer)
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
  function settle(job: SaveJob, saved: boolean): void {
    // Another note opened, or the draft was reloaded or rebased meanwhile.
    if (!base || job.generation !== generation) return
    if (saved) {
      base = { ...base, ...job.changes }
      return
    }
    pending = { id: job.id, changes: { ...job.changes, ...pending?.changes } }
    schedule()
  }

  async function run(job: SaveJob): Promise<void> {
    const current = base && job.generation === generation ? base : job.base
    inFlight = job
    let saved = false
    try {
      saved = await save(job.id, job.changes, draftGuard(current, job.changes))
    } finally {
      inFlight = null
    }
    settle(job, saved)
  }

  function flush(): Promise<void> {
    clearTimeout(timer)
    const current = pending
    pending = null
    if (!current || !base) return queue
    const job: SaveJob = { ...current, base, generation }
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
    void flush()
  }, true)

  return { title, body, edit, flush }
}
