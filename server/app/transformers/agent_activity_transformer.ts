import type AgentActivity from '#models/agent_activity'
import type { AgentActivity as AgentActivityWire } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { toIsoDateTime } from '#helpers/iso_date_time'

/**
 * One agent tool call as pulled by the apps (`AgentActivity`).
 */
export default class AgentActivityTransformer extends BaseTransformer<AgentActivity> {
  toObject(): AgentActivityWire {
    const activity = this.resource
    return {
      id: activity.id,
      user_id: activity.userId,
      sync_seq: activity.syncSeq,
      token_id: activity.tokenId,
      token_name: activity.tokenName,
      tool: activity.tool,
      action: activity.action,
      note_id: activity.noteId,
      created_at: toIsoDateTime(activity.createdAt),
    }
  }
}
