import { brand } from '@calepin/shared/brand'
import { defaultPullLimit, type SyncMutation } from '@calepin/shared'
import type { SyncTransport } from '@/api/sync'
import type { LocalDatabase } from '@/db/database'
import { newId, nowIso } from '@/helpers/clock'
import {
  classifySyncError,
  isRefusedBatch,
  isRetryable,
  pullsAfterPushFailure,
  requestedWait,
  type SyncProblem,
} from '@/helpers/sync_errors'
import { backoffDelay, delayAfterCycle, syncTimings } from '@/helpers/sync_timing'
import {
  applyPullPage,
  freezeNextBatch,
  ensurePullBackfill,
  markInitialPullDone,
  readCursor,
  reconcileDefaults,
} from './local_store'
import { withExclusiveLock, type LockManagerLike } from './lock'
import { applyPushResults, rejectAlone, type RejectionLog } from './push_results'
import { restoreNoteLinks } from './restored_links'
import { SyncTriggers } from './triggers'

const stopped = Symbol('stopped')

/** Raised inside a cycle interrupted by `stop()`. */
class SyncStoppedError extends Error {}

/** One-shot signal settled by `fire()`. */
class StopSignal {
  private resolve!: (value: typeof stopped) => void
  readonly fired = new Promise<typeof stopped>((resolve) => (this.resolve = resolve))

  fire(): void {
    this.resolve(stopped)
  }
}

export interface SyncStatus {
  syncing: boolean
  /** Why the last cycle failed; null after a successful one. */
  problem: SyncProblem | null
  lastSyncedAt: string | null
}

/** `busy`: another cycle (this tab or another one) holds the lock. */
export type CycleOutcome = 'synced' | 'busy' | 'failed' | 'stopped'

export interface SyncEngineOptions {
  db: LocalDatabase
  userId: string
  transport: SyncTransport
  /** Localized title of a conflict copy, from the note title and the time. */
  copyTitle: (title: string, now: string) => string
  onStatus?: (status: SyncStatus) => void
  /**
   * A cycle failed because the server could not be reached (network error).
   * Unlike `navigator.onLine` or the `offline` event, which can be wrong
   * while the server still answers, this one tried.
   */
  onUnreachable?: () => void
  onRejected?: (rejection: RejectionLog) => void
  /** Attachments removed by a pull (deleted on another device): their object URLs must not outlive them. */
  onAttachmentsRemoved?: (ids: string[]) => void
  /** Web Locks (default: the browser's, if any). */
  locks?: LockManagerLike | null
  now?: () => string
  newId?: () => string
  /** Largest push body in bytes (default: `maxPushBytes`). */
  maxPushBytes?: number
}

/**
 * Background sync of one user's local database (SPEC §6,
 * docs/sync-protocol.md "Cycle"): push the outbox, then pull until
 * `has_more` is false. One cycle at a time across tabs; retried with
 * exponential backoff, or after the wait a 429 asks for; stopped by an
 * expired session or another account's session (outbox kept) until the next
 * `start()`.
 */
export class SyncEngine {
  private status: SyncStatus = { syncing: false, problem: null, lastSyncedAt: null }
  private failures = 0
  /** Set by `stop()`, cleared by `start()`. */
  private stopped = false
  /** Settles when `stop()` is called: a pending request is abandoned. */
  private stopSignal = new StopSignal()
  /**
   * Set by a 401 or a session of another account: no more cycles until
   * `start()` (after a new sign-in). `syncNow()` does not lift it.
   */
  private halted = false
  /** A trigger fired during a cycle: run again right after it. */
  private rerun = false
  private current: Promise<CycleOutcome> | null = null
  /** Longest wait the server asked for during the cycle (429), in ms; 0: none. */
  private askedWaitMs = 0
  private readonly triggers: SyncTriggers

  constructor(private readonly options: SyncEngineOptions) {
    this.triggers = new SyncTriggers({
      run: () => void this.runCycle(),
      onOffline: () => this.setStatus({ problem: 'offline' }),
      onOnline: () => (this.failures = 0),
      allowsWriteTrigger: () => this.failures === 0,
    })
  }

  get lockName(): string {
    return `${brand.slug}-sync-${this.options.userId}`
  }

  /** Starts the triggers and runs a first cycle. */
  start(): void {
    this.stopped = false
    this.stopSignal = new StopSignal()
    this.halted = false
    this.triggers.attach()
    this.triggers.schedule(0)
  }

  /**
   * Stops the triggers and waits for the running cycle: a pending request
   * is abandoned (its answer is ignored), a local transaction finishes.
   */
  async stop(): Promise<void> {
    this.stopped = true
    this.stopSignal.fire()
    this.triggers.detach()
    await this.current?.catch(() => undefined)
  }

  /**
   * The server signalled new data (SSE): pull soon, unless retrying with
   * backoff (the server is struggling) or stopped.
   */
  serverChanged(): void {
    if (this.stopped || this.failures > 0) return
    this.triggers.schedule(syncTimings.afterServerSignalMs)
  }

  /** Runs a cycle now (`syncNow` of the store); 'stopped' after an auth stop. */
  syncNow(): Promise<CycleOutcome> {
    return this.runCycle()
  }

  /**
   * Runs a cycle that starts after this call: a running cycle (which may
   * have frozen its batch before the latest writes) is waited for first.
   */
  async syncAfterWrites(): Promise<CycleOutcome> {
    await this.current?.catch(() => undefined)
    return this.runCycle()
  }

  /** Runs one cycle unless one is already running, then plans the next one. */
  runCycle(): Promise<CycleOutcome> {
    if (this.current) {
      this.rerun = true
      return this.current
    }
    this.current = this.lockedCycle().finally(() => (this.current = null))
    return this.current
  }

  private async lockedCycle(): Promise<CycleOutcome> {
    if (this.halted || this.stopped) return 'stopped'
    this.setStatus({ syncing: true })
    this.askedWaitMs = 0
    try {
      const outcome = await withExclusiveLock(this.lockName, () => this.cycle(), this.options.locks)
      return this.succeeded(outcome.acquired ? 'synced' : 'busy')
    } catch (error) {
      if (error instanceof SyncStoppedError) return 'stopped'
      return this.failed(classifySyncError(error))
    }
  }

  private succeeded(outcome: 'synced' | 'busy'): CycleOutcome {
    this.failures = 0
    if (outcome === 'synced') this.triggers.release()
    const lastSyncedAt = outcome === 'synced' ? this.now() : this.status.lastSyncedAt
    this.setStatus({ syncing: false, problem: null, lastSyncedAt })
    const delay = delayAfterCycle(outcome, this.rerun)
    this.rerun = false
    // `schedule`, not `reschedule`: a write made during the cycle keeps its sooner run.
    this.triggers.schedule(delay)
    return outcome
  }

  private failed(problem: SyncProblem): CycleOutcome {
    this.setStatus({ syncing: false, problem })
    if (problem === 'offline' && !this.stopped) this.options.onUnreachable?.()
    if (!isRetryable(problem)) {
      this.halted = true
      this.triggers.detach()
      return 'failed'
    }
    this.failures += 1
    if (this.askedWaitMs > 0) this.triggers.hold(this.askedWaitMs)
    this.triggers.reschedule(this.askedWaitMs || backoffDelay(this.failures))
    return 'failed'
  }

  /**
   * Push, then pull. A push refused by the server (5xx, 429) or failing
   * locally does not prevent pulling: the cycle still fails afterwards, so
   * the engine backs off, but the device gets the other devices' changes.
   */
  private async cycle(): Promise<void> {
    const pushError = await this.pushAll().then(
      () => null,
      (error: unknown) => error
    )
    if (pushError && !this.pullsAfter(pushError)) throw pushError
    await this.pullAll()
    await reconcileDefaults(this.options.db, this.now())
    // Restored links are pushed by a cycle run right after this one.
    if (await restoreNoteLinks(this.options.db, this.now())) this.rerun = true
    if (pushError) throw pushError
  }

  private pullsAfter(error: unknown): boolean {
    return !(error instanceof SyncStoppedError) && pullsAfterPushFailure(classifySyncError(error))
  }

  private async pushAll(): Promise<void> {
    const { db, maxPushBytes } = this.options
    // Each round sends at least one mutation or drops entries: bounded.
    const rounds = (await db.outbox.count()) + 10
    for (let round = 0; round < rounds; round += 1) {
      const mutations = await freezeNextBatch(db, { maxBytes: maxPushBytes })
      if (mutations.length === 0) return
      await this.pushBatch(mutations)
    }
  }

  /**
   * Sends a batch. A batch refused for its content (400, 413, 422) is
   * split in two halves, sent in order, until the faulty mutation is
   * alone; refused alone, it is dropped and its entity listed as not synced
   * (docs/sync-protocol.md "Lots refusés").
   */
  private async pushBatch(mutations: SyncMutation[]): Promise<void> {
    const { transport } = this.options
    try {
      const { results } = await this.request(() => transport.push(mutations))
      await applyPushResults(this.resultContext(), results)
    } catch (error) {
      if (!isRefusedBatch(error) || this.stopped) throw error
      const [first] = mutations
      if (mutations.length === 1 && first) return rejectAlone(this.resultContext(), first)
      const middle = Math.ceil(mutations.length / 2)
      await this.pushBatch(mutations.slice(0, middle))
      await this.pushBatch(mutations.slice(middle))
    }
  }

  private async pullAll(): Promise<void> {
    const { db, transport } = this.options
    await ensurePullBackfill(db)
    let since = await readCursor(db)
    for (;;) {
      const page = await this.request(() => transport.pull(since, defaultPullLimit))
      const removed = await applyPullPage(db, page)
      if (removed.length > 0) this.options.onAttachmentsRemoved?.(removed)
      const stalled = page.next_seq <= since
      since = page.next_seq
      if (!page.has_more || stalled) break
    }
    await markInitialPullDone(db)
  }

  /**
   * A network call, given up as soon as the engine is stopped. The wait a
   * 429 asks for is noted here: a pull failing after a refused push must
   * not make the engine forget it.
   */
  private async request<T>(call: () => Promise<T>): Promise<T> {
    const answer = call().catch((error: unknown) => {
      this.askedWaitMs = Math.max(this.askedWaitMs, requestedWait(error))
      throw error
    })
    const response = await Promise.race([answer, this.stopSignal.fired])
    if (this.stopped || response === stopped) throw new SyncStoppedError()
    return response as T
  }

  private resultContext() {
    const now = this.now()
    return {
      db: this.options.db,
      now,
      newId: this.options.newId ?? newId,
      copyTitle: (title: string) => this.options.copyTitle(title, now),
      onRejected: this.options.onRejected ?? (() => undefined),
    }
  }

  private now(): string {
    return (this.options.now ?? nowIso)()
  }

  private setStatus(changes: Partial<SyncStatus>): void {
    if (this.stopped) return
    this.status = { ...this.status, ...changes }
    this.options.onStatus?.(this.status)
  }
}
