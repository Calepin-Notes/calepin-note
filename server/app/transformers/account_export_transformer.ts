import type { AccountExportSnapshot, AccountExportSource } from '#types/account_export'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { inject } from '@adonisjs/core'
import PlanService from '#services/plan_service'
import AccountProfileTransformer from '#transformers/account_profile_transformer'
import AgentActivityTransformer from '#transformers/agent_activity_transformer'
import AssistantPromptTransformer from '#transformers/assistant_prompt_transformer'
import AttachmentTransformer from '#transformers/attachment_transformer'
import NoteRevisionTransformer from '#transformers/note_revision_transformer'
import NoteTagTransformer from '#transformers/note_tag_transformer'
import NoteTransformer from '#transformers/note_transformer'
import NotebookTransformer from '#transformers/notebook_transformer'
import SharedNoteTransformer from '#transformers/shared_note_transformer'
import TagTransformer from '#transformers/tag_transformer'
import TemplateTransformer from '#transformers/template_transformer'
import AccessTokenTransformer from '#transformers/access_token_transformer'

/**
 * Every row of an account export in its wire shape, composed from the
 * transformers of each entity. Secrets never get here: the profile picks
 * its fields (`AccountProfileTransformer`) and MCP tokens keep their name,
 * ability and dates only.
 */
export default class AccountExportTransformer extends BaseTransformer<AccountExportSource> {
  @inject()
  toObject(plans: PlanService): AccountExportSnapshot {
    const source = this.resource
    return {
      profile: new AccountProfileTransformer(source.user).toObject(plans),
      notebooks: source.notebooks.map((row) => new NotebookTransformer(row).toObject()),
      notes: source.notes.map((row) => new NoteTransformer(row).toObject()),
      tags: source.tags.map((row) => new TagTransformer(row).toObject()),
      note_tags: source.noteTags.map((row) => new NoteTagTransformer(row).toObject()),
      templates: source.templates.map((row) => new TemplateTransformer(row).toObject()),
      assistant_prompts: source.assistantPrompts.map((row) =>
        new AssistantPromptTransformer(row).toObject()
      ),
      attachments: source.attachments.map((row) => new AttachmentTransformer(row).toObject()),
      revisions: source.revisions.map((row) => new NoteRevisionTransformer(row).toObject()),
      shared_links: source.sharedNotes.map((row) => new SharedNoteTransformer(row).toObject()),
      access_tokens: source.accessTokens.map((token) => {
        // Picked one by one: the numeric id only addresses the token in the API.
        const summary = new AccessTokenTransformer(token).toObject()
        return {
          name: summary.name,
          ability: summary.ability,
          created_at: summary.created_at,
          last_used_at: summary.last_used_at,
        }
      }),
      agent_activity: source.agentActivity.map((row) =>
        new AgentActivityTransformer(row).toObject()
      ),
    }
  }
}
