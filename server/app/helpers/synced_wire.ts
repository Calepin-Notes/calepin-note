import type { DateTime } from 'luxon'
import type { SyncedEntityBase } from '@calepin/shared'
import { toIsoDateTime, toIsoDateTimeOrNull } from '#helpers/iso_date_time'

export interface SyncedRowFields {
  id: string
  userId: string
  revision: number
  syncSeq: number
  createdAt: DateTime
  updatedAt: DateTime
  deletedAt: DateTime | null
}

/**
 * Wire shape of the fields shared by every synced entity (SPEC §5). The
 * owner id is the requesting user's own: rows are always read in their scope.
 */
export function syncedBaseFields(row: SyncedRowFields): SyncedEntityBase {
  return {
    id: row.id,
    user_id: row.userId,
    revision: row.revision,
    sync_seq: row.syncSeq,
    created_at: toIsoDateTime(row.createdAt),
    updated_at: toIsoDateTime(row.updatedAt),
    deleted_at: toIsoDateTimeOrNull(row.deletedAt),
  }
}
