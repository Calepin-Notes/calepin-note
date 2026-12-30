import { inject } from '@adonisjs/core'
import type User from '#models/user'
import AgentActivity from '#models/agent_activity'
import AssistantPrompt from '#models/assistant_prompt'
import Attachment from '#models/attachment'
import Note from '#models/note'
import NoteRevision from '#models/note_revision'
import NoteTag from '#models/note_tag'
import Notebook from '#models/notebook'
import SharedNote from '#models/shared_note'
import Tag from '#models/tag'
import Template from '#models/template'
import OwnedRepository, { type OwnedModelClass } from '#services/owned_repository'
import AccessTokenService from '#services/access_token_service'
import type { AccountExportSource } from '#types/account_export'

/**
 * Reads everything a full account export carries (SPEC §8.8, §9), only
 * through the owner scope: another account's rows can never get in.
 */
@inject()
export default class AccountExportService {
  constructor(private tokens: AccessTokenService) {}

  /**
   * Every live row of the account, in a stable order. Soft-deleted rows
   * are left out here; trashed notes and their dependent rows are left out
   * by `exportedSnapshot`, like the offline export does.
   */
  async collect(user: User): Promise<AccountExportSource> {
    // One query after the other: an export is rare, and they may share a connection.
    return {
      user,
      notebooks: await this.live(user, Notebook),
      notes: await this.live(user, Note),
      tags: await this.live(user, Tag),
      noteTags: await this.live(user, NoteTag),
      templates: await this.live(user, Template),
      assistantPrompts: await this.live(user, AssistantPrompt),
      attachments: await this.live(user, Attachment),
      revisions: await this.revisions(user),
      sharedNotes: await this.live(user, SharedNote),
      accessTokens: await this.tokens.list(user),
      agentActivity: await this.agentActivity(user),
    }
  }

  /** Rows not soft-deleted, oldest first. */
  private live<M extends OwnedModelClass>(user: User, model: M) {
    const query = new OwnedRepository(model, user.id).query()
    // Read once the query exists: the model is booted by then and knows its table.
    const table = model.table
    return query
      .whereNull(`${table}.deleted_at`)
      .orderBy(`${table}.created_at`, 'asc')
      .orderBy(`${table}.id`, 'asc')
  }

  /** History, grouped by note, oldest revision first. */
  private revisions(user: User): Promise<NoteRevision[]> {
    return new OwnedRepository(NoteRevision, user.id)
      .query()
      .orderBy('note_revisions.note_id', 'asc')
      .orderBy('note_revisions.revision', 'asc')
      .orderBy('note_revisions.created_at', 'asc')
  }

  /** Agent tool calls, in the order they happened. */
  private agentActivity(user: User): Promise<AgentActivity[]> {
    return new OwnedRepository(AgentActivity, user.id)
      .query()
      .orderBy('agent_activity.sync_seq', 'asc')
  }
}
