import { onScopeDispose, ref, watch, type Ref } from 'vue'
import type { Note } from '@calepin/shared'

export interface NoteDraftChanges {
  title?: string
  body?: string
}

/**
 * Local copy of the open note's title and body, saved to Dexie at each
 * typing pause (SPEC §8.2), when another note is opened, when the page is
 * hidden or closed, and on unmount.
 * Changes coming from storage are applied only when nothing is pending or
 * being saved, so an older stored value never overwrites what the user typed.
 */
export function useNoteDraft(
  note: Ref<Note | null>,
  save: (id: string, changes: NoteDraftChanges) => Promise<void>,
  delay = 400
) {
  const title = ref('')
  const body = ref('')
  let pending: { id: string; changes: NoteDraftChanges } | null = null
  let saving = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  async function flush(): Promise<void> {
    clearTimeout(timer)
    const current = pending
    pending = null
    if (!current) return
    saving += 1
    try {
      await save(current.id, current.changes)
    } finally {
      saving -= 1
    }
  }

  function edit(changes: NoteDraftChanges): void {
    if (!note.value) return
    if (changes.title !== undefined) title.value = changes.title
    if (changes.body !== undefined) body.value = changes.body
    // Another note was opened and the switch watcher has not run yet: the
    // previous note's edits are saved on their own, never merged into this one.
    if (pending && pending.id !== note.value.id) void flush()
    pending = { id: note.value.id, changes: { ...pending?.changes, ...changes } }
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), delay)
  }

  watch(
    note,
    (next, previous) => {
      const switched = next?.id !== previous?.id
      if (previous && switched) void flush()
      if (!switched && (pending || saving > 0)) return
      title.value = next?.title ?? ''
      body.value = next?.body ?? ''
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
