import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import AgentActivity from '#models/agent_activity'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import RealtimeService from '#services/realtime_service'
import { AgentTokenRevokedError } from '#exceptions/agent_errors'
import type { AgentCall, AgentCaller } from '#types/agents'

/**
 * Agent activity (SPEC §5, §8.7): one row per MCP tool call, pulled by the
 * apps, plus an immediate SSE signal so that the note blinks at once.
 */
@inject()
export default class AgentActivityService {
  constructor(
    private writer: EntityWriteService,
    private realtime: RealtimeService
  ) {}

  /**
   * Holds the caller's token for the rest of the transaction (row share
   * lock): a revocation waits for the call to commit, and a token revoked
   * since the request was authenticated stops the call before anything is
   * written (its activity row would reference a deleted token). Filtered
   * on the caller's user: a token is only ever read for its owner.
   */
  async holdToken(trx: TransactionClientContract, caller: AgentCaller): Promise<void> {
    const token = await trx
      .from('auth_access_tokens')
      .select('id')
      .where('id', caller.tokenId)
      .where('tokenable_id', caller.user.id)
      .forShare()
      .first()
    if (!token) {
      throw new AgentTokenRevokedError()
    }
  }

  /**
   * Records a call. Must run inside `EntityWriteService.transaction()`:
   * the row takes a `sync_seq` like any pulled change.
   */
  async record(
    trx: TransactionClientContract,
    caller: AgentCaller,
    call: AgentCall
  ): Promise<AgentActivity> {
    return new OwnedRepository(AgentActivity, caller.user.id, trx).create({
      tokenId: caller.tokenId,
      tokenName: caller.tokenName,
      tool: call.tool,
      action: call.action,
      noteId: call.noteId,
      syncSeq: await this.writer.nextSyncSeq(trx),
      createdAt: DateTime.now(),
    })
  }

  /**
   * Signals a committed call to the user's open apps: the note blinks, and
   * the apps pull the new activity row (and the change, for a write).
   */
  announce(caller: AgentCaller, call: AgentCall): void {
    this.realtime.notify(caller.user.id, {
      type: 'agent_activity',
      action: call.action,
      note_id: call.noteId,
      token_name: caller.tokenName,
    })
  }

  /**
   * Deletes the activity older than `days` days, for every user, and
   * returns how many rows were deleted. Not owner-scoped on purpose: an
   * operator task over the whole table, reading nothing back. Apps prune
   * their local copy with the same window.
   */
  async purgeOlderThan(days: number): Promise<number> {
    const cutoff = DateTime.now().minus({ days })
    const deleted = await db
      .from(AgentActivity.table)
      .where('created_at', '<', cutoff.toJSDate())
      .delete()
    return Number(deleted)
  }
}
