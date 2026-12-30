import { DateTime } from 'luxon'
import { BaseSeeder } from '@adonisjs/lucid/seeders'
import { noteStatuses } from '@calepin/shared'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { AssistantPromptFactory } from '#database/factories/assistant_prompt_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'
import User from '#models/user'

/** Index of the seeded note written by the seeded agent. */
const agentNoteIndex = 1

/**
 * Demo data for local development: `node ace db:seed`
 * (`pnpm --filter server exec node ace db:seed`).
 *
 * Two users, to check per-user isolation by hand. Password of both: see
 * DEFAULT_TEST_PASSWORD in database/factories/user_factory.ts. Each one
 * gets nested notebooks, notes in every status (one pinned, one in the
 * trash), tags, a template, a prompt of the AI assistant, a short note history, an MCP token, some agent
 * activity (a note written by the agent stays unread) and public links (the
 * first note is shared, the third one was and its link is revoked). The
 * first-launch assistant is marked as done, as they already hold content:
 * the Help page opens it again.
 */
export default class MainSeeder extends BaseSeeder {
  static environment = ['development']

  async run() {
    const onboardingCompletedAt = DateTime.now()
    const users = await UserFactory.merge([
      { email: 'alice@example.test', locale: 'fr', onboardingCompletedAt },
      { email: 'bob@example.test', locale: 'en', onboardingCompletedAt },
    ]).createMany(2)
    // One user after the other: their rows take sync_seq values in order.
    for (const user of users) {
      await this.seedLibrary(user)
    }
  }

  private async seedLibrary(user: User) {
    const inbox = await NotebookFactory.merge({
      userId: user.id,
      name: 'Inbox',
      isDefault: true,
      position: 1,
    }).create()
    const projects = await NotebookFactory.merge({
      userId: user.id,
      name: 'Projects',
      position: 2,
    }).create()
    await NotebookFactory.merge({
      userId: user.id,
      name: 'Archive',
      parentId: projects.id,
      position: 1,
    }).create()

    // The second note is the one the seeded agent wrote (`seedAgent`):
    // unread, at the revision of its token-authored history entry.
    const notes = await NoteFactory.merge(
      noteStatuses.map((status, index) => ({
        userId: user.id,
        notebookId: index % 2 === 0 ? inbox.id : projects.id,
        status,
        pinned: index === 0,
        agentUnread: index === agentNoteIndex,
        revision: index === agentNoteIndex ? 2 : 1,
      }))
    ).createMany(noteStatuses.length)
    await NoteFactory.merge({ userId: user.id, notebookId: inbox.id }).apply('trashed').create()

    const tags = await TagFactory.merge({ userId: user.id }).createMany(3)
    await NoteTagFactory.merge(
      notes
        .slice(0, 3)
        .map((note, index) => ({ userId: user.id, noteId: note.id, tagId: tags[index]!.id }))
    ).createMany(3)
    await TemplateFactory.merge({ userId: user.id, title: 'Meeting notes' }).create()
    await AssistantPromptFactory.merge({
      userId: user.id,
      name: 'To English',
      instruction: 'Translate into English.',
    }).create()

    const [first] = notes
    await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: first!.id,
      revision: first!.revision,
      title: first!.title,
      body: first!.body,
    }).create()

    await SharedNoteFactory.merge({ userId: user.id, noteId: first!.id }).create()
    await SharedNoteFactory.apply('revoked')
      .merge({ userId: user.id, noteId: notes[2]!.id })
      .create()

    await this.seedAgent(user, notes[agentNoteIndex]!.id)
  }

  /**
   * A read_write MCP token named `claude-code` (its secret is not kept:
   * create a new token from the settings to connect a real agent), the
   * history entry of the note it wrote (created unread) and its activity.
   */
  private async seedAgent(user: User, noteId: string) {
    const token = await User.accessTokens.create(user, ['read_write'], { name: 'claude-code' })
    const tokenId = Number(token.identifier)
    await NoteRevisionFactory.merge({
      userId: user.id,
      noteId,
      revision: 2,
      author: 'claude-code',
      authorKind: 'token',
    }).create()
    await AgentActivityFactory.merge([
      {
        userId: user.id,
        tokenId,
        tokenName: 'claude-code',
        tool: 'read_note',
        action: 'read',
        noteId,
      },
      {
        userId: user.id,
        tokenId,
        tokenName: 'claude-code',
        tool: 'update_note',
        action: 'write',
        noteId,
      },
      {
        userId: user.id,
        tokenId,
        tokenName: 'claude-code',
        tool: 'list_notebooks',
        action: 'read',
        noteId: null,
      },
    ]).createMany(3)
  }
}
