import factory from '@adonisjs/lucid/factories'
import { agentActions } from '@calepin/shared'
import AgentActivity from '#models/agent_activity'
import { ensureOwner, nextSyncSeq } from '#database/factories/synced_defaults'

/**
 * Agent tool calls; owner, token and note overridable with
 * `.merge({ userId, tokenId, noteId })`. Without a merged owner, one is
 * created; the row takes a real `sync_seq`.
 */
export const AgentActivityFactory = factory
  .define(AgentActivity, ({ faker }) => ({
    tokenId: null,
    tokenName: faker.helpers.arrayElement(['claude-code', 'laptop agent', 'research bot']),
    tool: faker.helpers.arrayElement(['read_note', 'update_note', 'trash_note']),
    action: faker.helpers.arrayElement(agentActions),
    noteId: null,
  }))
  .before('create', async (_, activity, ctx) => {
    await ensureOwner(activity, ctx)
    activity.syncSeq ??= await nextSyncSeq(ctx)
  })
  .build()
