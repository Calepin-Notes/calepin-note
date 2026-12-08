import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { syncEntities, type SyncEntity } from '@calepin/shared'
import type { SyncChangeRow, SyncedRow } from '#types/sync'
import type User from '#models/user'
import OwnedRepository from '#services/owned_repository'
import { syncedEntities } from '#services/sync_entities'
import { mergePullPages, type PullPage } from '#helpers/sync_pull'

export interface PullCursor {
  since: number
  limit: number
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
  async pull(user: User, cursor: PullCursor): Promise<PullPage<SyncedRow>> {
    return db.transaction(
      async (trx) => {
        const pages: SyncChangeRow[][] = []
        // One query at a time: they share the snapshot's connection.
        for (const entity of syncEntities) {
          pages.push(await this.readTable(trx, { entity, ownerId: user.id, cursor }))
        }
        return mergePullPages(pages, cursor)
      },
      { isolationLevel: 'repeatable read' }
    )
  }

  private async readTable(
    trx: TransactionClientContract,
    input: { entity: SyncEntity; ownerId: string; cursor: PullCursor }
  ): Promise<SyncChangeRow[]> {
    const { model } = syncedEntities[input.entity]
    const rows = await new OwnedRepository(model, input.ownerId, trx)
      .query()
      .where(`${model.table}.sync_seq`, '>', input.cursor.since)
      .orderBy(`${model.table}.sync_seq`)
      .limit(input.cursor.limit + 1)
    return rows.map((row) => ({ entity: input.entity, row }))
  }
}
