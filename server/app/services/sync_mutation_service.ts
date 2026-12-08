import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import SyncMutation from '#models/sync_mutation'

/**
 * Maintenance of the stored push results (idempotence, SPEC §6).
 */
export default class SyncMutationService {
  /**
   * Deletes the stored results created more than `days` days ago, for
   * every user, and returns how many were deleted. Not owner-scoped on
   * purpose: an operator task over the whole table, reading nothing back.
   * A push replayed after the window is applied again, which the revision
   * checks turn into a conflict instead of a second write.
   */
  async purgeOlderThan(days: number): Promise<number> {
    const cutoff = DateTime.now().minus({ days })
    const deleted = await db
      .from(SyncMutation.table)
      .where('created_at', '<', cutoff.toJSDate())
      .delete()
    return Number(deleted)
  }
}
