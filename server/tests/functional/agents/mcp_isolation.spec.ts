import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { noteErrorCodes } from '@calepin/shared'
import { agentErrorCodes } from '#constants/agents'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { callTool, connectAgent, createAgentToken } from '#tests/utils/agents'

/**
 * Alice's library, and Bob's agent (Bob has his own default notebook).
 */
async function twoAccounts() {
  const [alice, bob] = await UserFactory.createMany(2)
  const aliceNotebook = await NotebookFactory.merge({
    userId: alice!.id,
    name: 'Secret',
    isDefault: true,
  }).create()
  await NotebookFactory.merge({ userId: bob!.id, name: 'Bob inbox', isDefault: true }).create()
  const aliceNote = await NoteFactory.merge({
    userId: alice!.id,
    notebookId: aliceNotebook.id,
    title: 'Private plan',
    body: 'confidential roadmap',
  }).create()
  const aliceTag = await TagFactory.merge({ userId: alice!.id, name: 'secret-tag' }).create()
  await NoteTagFactory.merge({
    userId: alice!.id,
    noteId: aliceNote.id,
    tagId: aliceTag.id,
  }).create()
  const aliceTemplate = await TemplateFactory.merge({ userId: alice!.id, title: 'Hidden' }).create()
  const bobToken = await createAgentToken(bob!)
  const bobAgent = await connectAgent(bobToken.secret)
  return { alice: alice!, bob: bob!, aliceNotebook, aliceNote, aliceTag, aliceTemplate, bobAgent }
}

async function noteRow(id: string) {
  return db.from('notes').where('id', id).firstOrFail()
}

test.group('MCP: isolation between accounts', (group) => {
  setupHttpGroup(group)

  test('cannot read a note of another user', async ({ assert }) => {
    const { aliceNote, bobAgent } = await twoAccounts()

    const { data, isError } = await callTool(bobAgent, 'read_note', { id: aliceNote.id })

    assert.isTrue(isError)
    assert.equal(data.error, noteErrorCodes.noteNotFound)
    assert.notInclude(JSON.stringify(data), 'confidential')
    await bobAgent.close()
  })

  test('answers like a missing note, so existence cannot be guessed', async ({ assert }) => {
    const { aliceNote, bobAgent } = await twoAccounts()

    const foreign = await callTool(bobAgent, 'read_note', { id: aliceNote.id })
    const missing = await callTool(bobAgent, 'read_note', {
      id: '0190c0de-0000-7000-8000-00000000ffff',
    })

    assert.deepEqual(foreign, missing)
    await bobAgent.close()
  })

  test('cannot change, append to, set the status of or trash a foreign note', async ({
    assert,
  }) => {
    const { aliceNote, bobAgent } = await twoAccounts()
    const before = await noteRow(aliceNote.id)

    const results = await Promise.all([
      callTool(bobAgent, 'update_note', { id: aliceNote.id, base_revision: 1, body: 'x' }),
      callTool(bobAgent, 'append_to_note', { id: aliceNote.id, text: 'x' }),
      callTool(bobAgent, 'set_status', { id: aliceNote.id, status: 'dropped' }),
      callTool(bobAgent, 'trash_note', { id: aliceNote.id }),
    ])

    assert.isTrue(results.every((result) => result.isError))
    assert.isTrue(results.every((result) => result.data.error === noteErrorCodes.noteNotFound))
    assert.deepEqual(await noteRow(aliceNote.id), before)
    await bobAgent.close()
  })

  test('cannot use or rename a foreign notebook', async ({ assert }) => {
    const { alice, aliceNotebook, bobAgent } = await twoAccounts()

    const byId = await callTool(bobAgent, 'create_note', {
      title: 'x',
      notebook: aliceNotebook.id,
    })
    const byName = await callTool(bobAgent, 'create_note', { title: 'x', notebook: 'Secret' })
    const asParent = await callTool(bobAgent, 'create_notebook', {
      name: 'x',
      parent: aliceNotebook.id,
    })
    const rename = await callTool(bobAgent, 'rename_notebook', {
      id: aliceNotebook.id,
      name: 'Pwned',
    })

    for (const result of [byId, byName, asParent, rename]) {
      assert.isTrue(result.isError)
      assert.equal(result.data.error, agentErrorCodes.notebookNotFound)
    }
    const notebook = await db.from('notebooks').where('id', aliceNotebook.id).firstOrFail()
    assert.equal(notebook.name, 'Secret')
    assert.lengthOf(
      await db.from('notes').where('notebook_id', aliceNotebook.id).whereNot('user_id', alice.id),
      0
    )
    await bobAgent.close()
  })

  test('cannot use a foreign template', async ({ assert }) => {
    const { aliceTemplate, bobAgent } = await twoAccounts()

    const { data, isError } = await callTool(bobAgent, 'create_note', {
      template: aliceTemplate.id,
    })

    assert.isTrue(isError)
    assert.equal(data.error, agentErrorCodes.templateNotFound)
    await bobAgent.close()
  })

  test('lists and searches its own data only', async ({ assert }) => {
    const { aliceTag, bobAgent } = await twoAccounts()

    const search = await callTool(bobAgent, 'search_notes', { query: 'confidential roadmap' })
    const byForeignTag = await callTool(bobAgent, 'search_notes', {
      query: 'roadmap',
      tag: aliceTag.id,
    })
    const notebooks = await callTool(bobAgent, 'list_notebooks')
    const tags = await callTool(bobAgent, 'list_tags')
    const templates = await callTool(bobAgent, 'list_templates')

    assert.deepEqual(search.data.notes, [])
    assert.deepEqual(byForeignTag.data.notes, [])
    assert.deepEqual(
      notebooks.data.notebooks.map((notebook: { name: string }) => notebook.name),
      ['Bob inbox']
    )
    assert.deepEqual(tags.data.tags, [])
    assert.deepEqual(templates.data.templates, [])
    await bobAgent.close()
  })

  test('reuses no foreign tag: a tag with the same name is created for its own user', async ({
    assert,
  }) => {
    const { bob, aliceTag, bobAgent } = await twoAccounts()

    await callTool(bobAgent, 'create_note', { title: 'x', tags: ['secret-tag'] })

    const bobTags = await db.from('tags').where('user_id', bob.id)
    assert.lengthOf(bobTags, 1)
    assert.notEqual(bobTags[0].id, aliceTag.id)
    await bobAgent.close()
  })

  test('records its activity for its own user only', async ({ assert }) => {
    const { alice, bob, aliceNote, bobAgent } = await twoAccounts()

    await callTool(bobAgent, 'read_note', { id: aliceNote.id })
    await callTool(bobAgent, 'list_tags')

    assert.lengthOf(await db.from('agent_activity').where('user_id', alice.id), 0)
    assert.lengthOf(await db.from('agent_activity').where('user_id', bob.id), 1)
    await bobAgent.close()
  })
})
