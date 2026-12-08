import { onLocalWrite } from '@/db/writes'
import { soonerDelay, syncTimings } from '@/helpers/sync_timing'

export interface TriggerHandlers {
  /** Starts a cycle. */
  run(): void
  onOffline(): void
  onOnline(): void
  /** False while retrying with backoff: typing does not shorten the wait. */
  allowsWriteTrigger(): boolean
}

/**
 * When the engine runs (SPEC §6 "Déclenchement"): at start, back online,
 * back in the foreground, 2 s after the last local write, then at the
 * delay the engine asks for (30 s, or the backoff delay).
 */
export class SyncTriggers {
  private timer: ReturnType<typeof setTimeout> | null = null
  private dueAt: number | null = null
  private detachers: (() => void)[] = []

  constructor(private readonly handlers: TriggerHandlers) {}

  get attached(): boolean {
    return this.detachers.length > 0
  }

  attach(): void {
    if (this.attached) return
    this.detachers = [
      this.listen(window, 'online', () => {
        this.handlers.onOnline()
        this.schedule(0)
      }),
      this.listen(window, 'offline', () => this.handlers.onOffline()),
      this.listen(document, 'visibilitychange', () => {
        if (document.visibilityState === 'visible') this.schedule(0)
      }),
      onLocalWrite(() => {
        if (this.handlers.allowsWriteTrigger()) this.schedule(syncTimings.afterWriteMs)
      }),
    ]
  }

  detach(): void {
    for (const detach of this.detachers) detach()
    this.detachers = []
    this.clear()
  }

  /** Runs in `delayMs`, unless a run is already due sooner. */
  schedule(delayMs: number): void {
    const remaining = this.dueAt === null ? null : Math.max(0, this.dueAt - Date.now())
    this.reschedule(soonerDelay(delayMs, remaining))
  }

  /** Replaces the planned run by one in `delayMs`. */
  reschedule(delayMs: number): void {
    this.clear()
    if (!this.attached) return
    this.dueAt = Date.now() + delayMs
    this.timer = setTimeout(() => {
      this.timer = null
      this.dueAt = null
      this.handlers.run()
    }, delayMs)
  }

  private clear(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.dueAt = null
  }

  private listen(target: EventTarget, type: string, listener: () => void): () => void {
    target.addEventListener(type, listener)
    return () => target.removeEventListener(type, listener)
  }
}
