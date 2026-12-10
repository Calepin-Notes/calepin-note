import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import type { CallToolResult } from '@modelcontextprotocol/server'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AgentAction } from '@calepin/shared'
import EntityWriteService from '#services/entity_write_service'
import AgentActivityService from '#services/agent_activity_service'
import RealtimeService from '#services/realtime_service'
import DomainException from '#exceptions/domain_exception'
import { StaleNoteRevisionError } from '#exceptions/agent_errors'
import { recordedAction } from '#helpers/agent_calls'
import type { AgentCaller } from '#types/agents'

/** What a tool's work returns: the data for the agent and the note it touched. */
export interface ToolOutcome {
  data: unknown
  noteId: string | null
  /**
   * False when a writing tool left everything as it was: the call is
   * recorded as a read and the apps are not told to pull.
   */
  wrote?: boolean
  /** Images returned next to the JSON data (base64). */
  images?: ToolImage[]
}

/** An image block of a tool result. */
export interface ToolImage {
  data: string
  mimeType: string
}

/** How a call is recorded in the activity. */
export interface ToolCallSpec {
  tool: string
  action: AgentAction
  /** Whether the call writes: the apps are then told to pull at once. */
  writes: boolean
}

/** Text block of a tool result: JSON the agent reads. */
function jsonResult(data: unknown, isError = false, images: ToolImage[] = []): CallToolResult {
  return {
    content: [
      { type: 'text', text: JSON.stringify(data, null, 2) },
      ...images.map((image) => ({ type: 'image' as const, ...image })),
    ],
    ...(isError ? { isError: true } : {}),
  }
}

/**
 * Runs every MCP tool call the same way (SPEC §10): one transaction under
 * the user's sync lock, the activity row in it, the SSE signals after the
 * commit. A domain error becomes a tool error the agent can read and
 * recover from; anything else is logged (never with note content) and
 * reported without details.
 */
@inject()
export default class ToolRunner {
  constructor(
    private writer: EntityWriteService,
    private activity: AgentActivityService,
    private realtime: RealtimeService
  ) {}

  async run(
    caller: AgentCaller,
    spec: ToolCallSpec,
    work: (trx: TransactionClientContract) => Promise<ToolOutcome>
  ): Promise<CallToolResult> {
    try {
      const outcome = await this.writer.transaction(caller.user.id, async (trx) => {
        await this.activity.holdToken(trx, caller)
        const result = await work(trx)
        await this.activity.record(trx, caller, {
          tool: spec.tool,
          action: recordedAction(spec.action, result.wrote),
          noteId: result.noteId,
        })
        return result
      })
      this.signal(caller, spec, outcome)
      return jsonResult(outcome.data, false, outcome.images)
    } catch (error) {
      return this.failure(caller, spec, error)
    }
  }

  private signal(caller: AgentCaller, spec: ToolCallSpec, outcome: ToolOutcome): void {
    const action = recordedAction(spec.action, outcome.wrote)
    this.activity.announce(caller, { tool: spec.tool, action, noteId: outcome.noteId })
    if (spec.writes && outcome.wrote !== false) {
      this.realtime.notify(caller.user.id, { type: 'changed' })
    }
  }

  private failure(caller: AgentCaller, spec: ToolCallSpec, error: unknown): CallToolResult {
    if (error instanceof StaleNoteRevisionError) {
      return jsonResult({ error: error.code, message: error.message, current: error.current }, true)
    }
    if (error instanceof DomainException) {
      return jsonResult({ error: error.code, message: error.message }, true)
    }
    logger.error({ err: error, userId: caller.user.id, tool: spec.tool }, 'MCP tool call failed')
    return jsonResult({ error: 'E_INTERNAL', message: 'The call failed. Try again later.' }, true)
  }
}
