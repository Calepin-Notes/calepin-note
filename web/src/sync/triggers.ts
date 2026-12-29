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
  /** No planned run before this time (the server asked to wait). */
  private heldUntil = 0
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
    this.release()
    this.clear()
  }

  /**
   * The server asked to wait `delayMs` (429): no trigger runs a cycle
   * sooner, back online or in the foreground included.
   */
  hold(delayMs: number): void {
    this.heldUntil = Date.now() + delayMs
  }

  /** The server answers again: the wait is over. */
  release(): void {
    this.heldUntil = 0
  }

  /** Runs in `delayMs`, unless a run is already due sooner. */
  schedule(delayMs: number): void {
    const remaining = this.dueAt === null ? null : Math.max(0, this.dueAt - Date.now())
    this.reschedule(soonerDelay(delayMs, remaining))
  }

  /** Replaces the planned run by one in `requestedMs`, or at the end of the wait the server asked for. */
  reschedule(requestedMs: number): void {
    this.clear()
    if (!this.attached) return
    const delayMs = Math.max(requestedMs, this.heldUntil - Date.now())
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
