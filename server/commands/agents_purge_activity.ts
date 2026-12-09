import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { agentActivityRetentionDays } from '@calepin/shared'
import AgentActivityService from '#services/agent_activity_service'

/**
 * Purges the agent activity older than the retention window (SPEC §5).
 * Meant to run daily from the production scheduler (cron, phase 16).
 */
export default class AgentsPurgeActivity extends BaseCommand {
  static commandName = 'agents:purge-activity'
  static description = 'Delete agent activity older than the retention window'

  static options: CommandOptions = {
    startApp: true,
  }

  @flags.number({
    description: `Age in days beyond which activity is deleted (default ${agentActivityRetentionDays})`,
    default: agentActivityRetentionDays,
  })
  declare days: number

  async run() {
    if (!Number.isInteger(this.days) || this.days < 1) {
      this.logger.error('--days must be a whole number of days, 1 or more')
      this.exitCode = 1
      return
    }
    const service = await this.app.container.make(AgentActivityService)
    const deleted = await service.purgeOlderThan(this.days)
    this.logger.success(`Deleted ${deleted} agent activity row(s) older than ${this.days} days`)
  }
}
