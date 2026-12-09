import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { entityFieldLimits } from '@calepin/shared'
import AgentNoteService from '#services/agent_note_service'
import EntityWriteService from '#services/entity_write_service'
import { FieldTooLongError } from '#exceptions/agent_errors'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { createAgentToken } from '#tests/utils/agents'

async function writerSetup(body: string) {
  const user = await UserFactory.create()
  const notebook = await NotebookFactory.merge({ userId: user.id, isDefault: true }).create()
  const note = await NoteFactory.merge({ userId: user.id, notebookId: notebook.id, body }).create()
  const { id: tokenId } = await createAgentToken(user, { name: 'agent' })
  return {
    note,
    caller: { user, tokenId, tokenName: 'agent', canWrite: true },
    writer: await app.container.make(EntityWriteService),
    service: await app.container.make(AgentNoteService),
  }
}

test.group('AgentNoteService.append', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('appends up to the body limit', async ({ assert }) => {
    const { note, caller, writer, service } = await writerSetup(
      'x'.repeat(entityFieldLimits.body - 2)
    )

    await writer.transaction(caller.user.id, (trx) =>
      service.append(trx, caller, { id: note.id, text: 'y' })
    )

    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.lengthOf(row.body, entityFieldLimits.body)
  })

  test('refuses an append that would outgrow the body limit', async ({ assert }) => {
    const { note, caller, writer, service } = await writerSetup(
      'x'.repeat(entityFieldLimits.body - 10)
    )

    const error = await writer
      .transaction(caller.user.id, (trx) =>
        service.append(trx, caller, { id: note.id, text: 'y'.repeat(100) })
      )
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, FieldTooLongError)
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.equal(row.revision, note.revision)
  })
})
