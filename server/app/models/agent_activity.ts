import { v7 as uuidv7 } from 'uuid'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate } from '@adonisjs/lucid/orm'
import { AgentActivitySchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * One MCP tool call (SPEC §5, §10). Written by the server only, pulled by
 * the clients in `sync_seq` order, never updated, purged after
 * `agentActivityRetentionDays` by `node ace agents:purge-activity`.
 */
export default class AgentActivity extends compose(AgentActivitySchema, withOwner()) {
  static table = 'agent_activity'
  static selfAssignPrimaryKey = true
  static updatedAt = false

  @beforeCreate()
  static assignId(activity: AgentActivity) {
    activity.id ??= uuidv7()
  }
}
