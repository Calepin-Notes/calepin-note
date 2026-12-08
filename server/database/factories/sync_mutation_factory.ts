import { v7 as uuidv7 } from 'uuid'
import factory from '@adonisjs/lucid/factories'
import SyncMutation from '#models/sync_mutation'
import { ensureOwner } from '#database/factories/synced_defaults'

/**
 * Stored push results; owner overridable with `.merge({ userId })`.
 */
export const SyncMutationFactory = factory
  .define(SyncMutation, ({ faker }) => {
    const mutationId = uuidv7()
    return {
      mutationId,
      fingerprint: faker.string.hexadecimal({ length: 64, casing: 'lower', prefix: '' }),
      result: {
        mutation_id: mutationId,
        status: 'accepted' as const,
        revision: 1,
        sync_seq: faker.number.int({ min: 1, max: 1_000_000 }),
      },
    }
  })
  .before('create', async (_, mutation, ctx) => {
    await ensureOwner(mutation, ctx)
  })
  .build()
