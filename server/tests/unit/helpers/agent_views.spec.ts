import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import {
  attachmentView,
  excerptLength,
  noteHitView,
  noteWriteView,
  notebookView,
  tagView,
  templateView,
} from '#helpers/agent_views'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'

const ownerId = '0190c0de-0000-7000-8000-00000000aaaa'

test.group('helpers / agent_views', () => {
  test('shows an attachment without its owner', async ({ assert }) => {
    const attachment = await AttachmentFactory.merge({ userId: ownerId }).make()

    const view = attachmentView(attachment)

    assert.deepEqual(view, {
      id: attachment.id,
      note_id: attachment.noteId,
      filename: attachment.filename,
      mime_type: 'image/png',
      size_bytes: attachment.sizeBytes,
      sha256: attachment.sha256,
    })
    assert.notInclude(JSON.stringify(view), ownerId)
  })

  test('shows a notebook without its owner', async ({ assert }) => {
    const notebook = await NotebookFactory.merge({ userId: ownerId, parentId: null }).make()

    const view = notebookView(notebook)

    assert.deepEqual(view, {
      id: notebook.id,
      name: notebook.name,
      parent_id: null,
      is_default: notebook.isDefault,
    })
    assert.notInclude(JSON.stringify(view), ownerId)
  })

  test('shows a tag with its color', async ({ assert }) => {
    const tag = await TagFactory.merge({ userId: ownerId, name: 'idea', color: 'mint' }).make()

    assert.deepEqual(tagView(tag), { id: tag.id, name: 'idea', color: 'mint' })
  })

  test('shows the agent instructions of a template, not its body', async ({ assert }) => {
    const template = await TemplateFactory.merge({
      userId: ownerId,
      title: 'Daily',
      body: '<!-- agent: fill the agenda -->\n# Agenda',
    }).make()

    assert.deepEqual(templateView(template), {
      id: template.id,
      title: 'Daily',
      agent_instructions: ['fill the agenda'],
    })
  })

  test('shows a search hit with a short excerpt', async ({ assert }) => {
    const note = await NoteFactory.merge({
      userId: ownerId,
      body: 'x'.repeat(excerptLength + 50),
      updatedAt: DateTime.fromISO('2026-12-09T10:00:00Z'),
    }).make()

    const hit = noteHitView(note, ['work'])

    assert.equal(hit.excerpt, `${'x'.repeat(excerptLength)}…`)
    assert.deepEqual(hit.tags, ['work'])
    assert.equal(hit.updated_at, '2026-12-09T10:00:00.000Z')
    assert.notInclude(JSON.stringify(hit), ownerId)
  })

  test('summarizes a written note for the next call', async ({ assert }) => {
    const note = await NoteFactory.merge({ userId: ownerId, revision: 3, trashedAt: null }).make()

    assert.deepEqual(noteWriteView(note), {
      id: note.id,
      title: note.title,
      status: note.status,
      notebook_id: note.notebookId,
      revision: 3,
      trashed: false,
    })
  })
})
