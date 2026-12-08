import { brand } from '@calepin/shared/brand'
import { defaultPullLimit, maxPushMutations } from '@calepin/shared'
import type { SyncTransport } from '@/api/sync'
import type { LocalDatabase } from '@/db/database'
import { newId, nowIso } from '@/helpers/clock'
import { classifySyncError, isRetryable, type SyncProblem } from '@/helpers/sync_errors'
import { backoffDelay, syncTimings } from '@/helpers/sync_timing'
import {
  applyPullPage,
  freezeNextBatch,
  markInitialPullDone,
  readCursor,
  reconcileDefaults,
} from './local_store'
import { withExclusiveLock, type LockManagerLike } from './lock'
import { applyPushResults, type RejectionLog } from './push_results'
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
  onRejected?: (rejection: RejectionLog) => void
  /** Web Locks (default: the browser's, if any). */
  locks?: LockManagerLike | null
  now?: () => string
  newId?: () => string
}

/**
 * Background sync of one user's local database (SPEC §6,
 * docs/sync-protocol.md "Cycle"): push the outbox, then pull until
 * `has_more` is false. One cycle at a time across tabs; retried with
 * exponential backoff; stopped by an expired session (outbox kept).
 */
export class SyncEngine {
  private status: SyncStatus = { syncing: false, problem: null, lastSyncedAt: null }
  private failures = 0
  /** Set by `stop()`, cleared by `start()`. */
  private stopped = false
  /** Settles when `stop()` is called: a pending request is abandoned. */
  private stopSignal = new StopSignal()
  /** Set by a 401: no more cycles until `syncNow()` (after a new sign-in). */
  private authExpired = false
  /** A trigger fired during a cycle: run again right after it. */
  private rerun = false
  private current: Promise<CycleOutcome> | null = null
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
    this.authExpired = false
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

  /** Runs a cycle now (`syncNow` of the store). */
  syncNow(): Promise<CycleOutcome> {
    if (this.authExpired && !this.stopped) {
      this.authExpired = false
      this.triggers.attach()
    }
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
    if (this.authExpired || this.stopped) return 'stopped'
    this.setStatus({ syncing: true })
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
    const lastSyncedAt = outcome === 'synced' ? this.now() : this.status.lastSyncedAt
    this.setStatus({ syncing: false, problem: null, lastSyncedAt })
    const delay = this.rerun ? 0 : syncTimings.intervalMs
    this.rerun = false
    this.triggers.reschedule(delay)
    return outcome
  }

  private failed(problem: SyncProblem): CycleOutcome {
    this.setStatus({ syncing: false, problem })
    if (!isRetryable(problem)) {
      this.authExpired = true
      this.triggers.detach()
      return 'failed'
    }
    this.failures += 1
    this.triggers.reschedule(backoffDelay(this.failures))
    return 'failed'
  }

  private async cycle(): Promise<void> {
    await this.pushAll()
    await this.pullAll()
    await reconcileDefaults(this.options.db, this.now())
  }

  private async pushAll(): Promise<void> {
    const { db, transport } = this.options
    const rounds = Math.ceil((await db.outbox.count()) / maxPushMutations) + 10
    for (let round = 0; round < rounds; round += 1) {
      const mutations = await freezeNextBatch(db)
      if (mutations.length === 0) return
      const { results } = await this.request(() => transport.push(mutations))
      await applyPushResults(this.resultContext(), results)
    }
  }

  private async pullAll(): Promise<void> {
    const { db, transport } = this.options
    let since = await readCursor(db)
    for (;;) {
      const page = await this.request(() => transport.pull(since, defaultPullLimit))
      await applyPullPage(db, page)
      const stalled = page.next_seq <= since
      since = page.next_seq
      if (!page.has_more || stalled) break
    }
    await markInitialPullDone(db)
  }

  /** A network call, given up as soon as the engine is stopped. */
  private async request<T>(call: () => Promise<T>): Promise<T> {
    const response = await Promise.race([call(), this.stopSignal.fired])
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
