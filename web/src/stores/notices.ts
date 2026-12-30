import { ref } from 'vue'
import { defineStore } from 'pinia'

/** How long a notice stays when nothing else is asked (ms). */
export const noticeMs = 4000

export interface NoticeOptions {
  /** What the notice is about: a new one takes the place of the last one of the same key. */
  key: string
  /** Already translated, shown as plain text. */
  text: string
  /** `error` is announced at once, and carries an icon. */
  tone?: 'info' | 'error'
  /** Technical reason of an error, folded under the text. */
  detail?: string
  /** One thing to do about it (Undo…). The notice goes away first. */
  action?: { label: string; run: () => unknown }
  /** How long it stays (ms); `null`: until the user closes it. */
  duration?: number | null
}

export interface Notice extends NoticeOptions {
  id: number
  tone: 'info' | 'error'
  duration: number | null
}

/**
 * The one queue of short messages of the app (issue #303), shown by
 * `NoticeStack` at the bottom of every screen, oldest first.
 */
export const useNoticesStore = defineStore('notices', () => {
  const notices = ref<Notice[]>([])
  const timers = new Map<string, ReturnType<typeof setTimeout>>()
  let lastId = 0

  /** Keeps a notice while the user is on it (pointer or focus). */
  function hold(key: string): void {
    clearTimeout(timers.get(key))
    timers.delete(key)
  }

  function dismiss(key: string): void {
    hold(key)
    notices.value = notices.value.filter((notice) => notice.key !== key)
  }

  /** Lets a notice go after its delay. */
  function release(key: string): void {
    hold(key)
    const duration = notices.value.find((notice) => notice.key === key)?.duration ?? null
    if (duration !== null)
      timers.set(
        key,
        setTimeout(() => dismiss(key), duration)
      )
  }

  function show({ tone = 'info', duration = noticeMs, ...options }: NoticeOptions): void {
    dismiss(options.key)
    // A new id each time: the same text said again is a new message for a screen reader.
    notices.value = [...notices.value, { ...options, tone, duration, id: ++lastId }]
    release(options.key)
  }

  /** Changes the text of a notice still there: one the user closed does not come back. */
  function update(key: string, text: string): void {
    notices.value = notices.value.map((notice) => (notice.key === key ? { ...notice, text } : notice))
  }

  return { notices, show, update, dismiss, hold, release }
})
