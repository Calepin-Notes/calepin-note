import { BaseSeeder } from '@adonisjs/lucid/seeders'
import { noteStatuses } from '@calepin/shared'
import type User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'

/**
 * Demo data for local development: `node ace db:seed`
 * (`pnpm --filter server exec node ace db:seed`).
 *
 * Two users, to check per-user isolation by hand. Password of both: see
 * DEFAULT_TEST_PASSWORD in database/factories/user_factory.ts. Each one
 * gets nested notebooks, notes in every status (one pinned, one in the
 * trash), tags, a template and a short note history.
 */
export default class MainSeeder extends BaseSeeder {
  static environment = ['development']

  async run() {
    const users = await UserFactory.merge([
      { email: 'alice@example.test', locale: 'fr' },
      { email: 'bob@example.test', locale: 'en' },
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

    const notes = await NoteFactory.merge(
      noteStatuses.map((status, index) => ({
        userId: user.id,
        notebookId: index % 2 === 0 ? inbox.id : projects.id,
        status,
        pinned: index === 0,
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

    const [first] = notes
    await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: first!.id,
      revision: first!.revision,
      title: first!.title,
      body: first!.body,
    }).create()
  }
}
