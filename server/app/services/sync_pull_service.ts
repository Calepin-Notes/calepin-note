import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { PulledEntity } from '@calepin/shared'
import type { PulledRow, SyncChangeRow } from '#types/sync'
import type User from '#models/user'
import OwnedRepository from '#services/owned_repository'
import { pulledModel } from '#services/sync_entities'
import { entitiesToPull, mergePullPages, type PullPage } from '#helpers/sync_pull'

export interface PullCursor {
  since: number
  limit: number
  /** Also read the pull-only tables (`pullIncludeActivityParam`). */
  includeActivity?: boolean
  /** Also read attachment metadata (`pullIncludeAttachmentsParam`). */
  includeAttachments?: boolean
  /** Also read the public links (`pullIncludeSharesParam`). */
  includeShares?: boolean
  /** Also read the prompts of the AI assistant (`pullIncludeAssistantPromptsParam`). */
  includeAssistantPrompts?: boolean
}

/**
 * Pull side of the sync protocol (SPEC §6): the user's changes after a
 * cursor, all tables together, in `sync_seq` order, deletions included.
 */
export default class SyncPullService {
  /**
   * One page of changes. Every table is read in a single REPEATABLE READ
   * snapshot: a change committed between two table reads could otherwise
   * be skipped, the page's `next_seq` jumping over it. Each table is read
   * through the owner scope on its `(user_id, sync_seq)` index, `limit + 1`
   * rows at most, then the pages are merged.
   */
  async pull(user: User, cursor: PullCursor): Promise<PullPage<PulledRow>> {
    return db.transaction(
      async (trx) => {
        const pages: SyncChangeRow[][] = []
        // One query at a time: they share the snapshot's connection.
        for (const entity of entitiesToPull({
          includeActivity: cursor.includeActivity ?? false,
          includeAttachments: cursor.includeAttachments ?? false,
          includeShares: cursor.includeShares ?? false,
          includeAssistantPrompts: cursor.includeAssistantPrompts ?? false,
        })) {
          pages.push(await this.readTable(trx, { entity, ownerId: user.id, cursor }))
        }
        return mergePullPages(pages, cursor)
      },
      { isolationLevel: 'repeatable read' }
    )
  }

  private async readTable(
    trx: TransactionClientContract,
    input: { entity: PulledEntity; ownerId: string; cursor: PullCursor }
  ): Promise<SyncChangeRow[]> {
    const model = pulledModel(input.entity)
    const rows = await new OwnedRepository(model, input.ownerId, trx)
      .query()
      .where(`${model.table}.sync_seq`, '>', input.cursor.since)
      .orderBy(`${model.table}.sync_seq`)
      .limit(input.cursor.limit + 1)
    return rows.map((row) => ({ entity: input.entity, row }))
  }
}
