import db from '@adonisjs/lucid/services/db'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import type { FactoryContextContract } from '@adonisjs/lucid/types/factory'
import { UserFactory } from '#database/factories/user_factory'

interface SyncedRow {
  userId: string
  syncSeq: number
}

/**
 * Runs a nested factory on the client of the factory being created. Inside
 * a test's global transaction, a nested factory on its own client would
 * wait for the outer one forever.
 */
export function onSameClient<Builder extends { client(client: QueryClientContract): Builder }>(
  builder: Builder,
  ctx: FactoryContextContract
): Builder {
  return ctx.$trx ? builder.client(ctx.$trx) : builder
}

/**
 * Next value of the global `sync_seq` sequence, as the sync service would
 * hand it out.
 */
export async function nextSyncSeq(ctx: FactoryContextContract): Promise<number> {
  const result = await (ctx.$trx ?? db).rawQuery(`SELECT nextval('sync_seq') AS seq`)
  return Number(result.rows[0].seq)
}

/**
 * Owner of a row being created: the merged one, or a new user.
 */
export async function ensureOwner(
  row: { userId: string },
  ctx: FactoryContextContract
): Promise<string> {
  if (!row.userId) {
    const owner = await onSameClient(UserFactory.merge({}), ctx).create()
    row.userId = owner.id
  }
  return row.userId
}

/**
 * Factory `before('create')` hook of synced entities: creates an owner when
 * none was merged and takes a real `sync_seq`. Run it after creating the
 * parents of the row, so that they get smaller `sync_seq` values.
 */
export async function fillSyncedDefaults(
  row: SyncedRow,
  ctx: FactoryContextContract
): Promise<void> {
  await ensureOwner(row, ctx)
  row.syncSeq ??= await nextSyncSeq(ctx)
}
