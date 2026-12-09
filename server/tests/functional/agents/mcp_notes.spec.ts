import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { entityFieldLimits, type SyncPullResponse } from '@calepin/shared'
import { agentErrorCodes } from '#constants/agents'
import { setupHttpGroup } from '#tests/utils/http'
import { pullAs } from '#tests/utils/sync'
import User from '#models/user'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { callTool, captureBroadcasts, connectAgent, createAgentToken } from '#tests/utils/agents'

/** A user with a default notebook and a connected read_write agent. */
async function agentSetup(tokenName = 'claude-code') {
  const user = await UserFactory.create()
  const inbox = await NotebookFactory.merge({
    userId: user.id,
    name: 'Inbox',
    isDefault: true,
    position: 1,
  }).create()
  const { secret } = await createAgentToken(user, { name: tokenName })
  const agent = await connectAgent(secret)
  return { user, inbox, agent }
}

async function revisionsOf(noteId: string) {
  return db
    .from('note_revisions')
    .where('note_id', noteId)
    .orderBy('revision')
    .select('revision', 'author', 'author_kind', 'body')
}

async function activityOf(userId: string) {
  return db
    .from('agent_activity')
    .where('user_id', userId)
    .orderBy('sync_seq')
    .select('token_name', 'tool', 'action', 'note_id')
}

test.group('MCP: create_note', (group) => {
  setupHttpGroup(group)

  test('creates an unread note in the default notebook, authored by the token', async ({
    assert,
  }) => {
    const { user, inbox, agent } = await agentSetup('laptop agent')

    const { data, isError } = await callTool(agent, 'create_note', {
      title: 'Plan',
      body: '# Steps',
      tags: ['work', 'Work', 'ideas'],
      status: 'active',
    })

    assert.isFalse(isError)
    const row = await db.from('notes').where('id', data.id).firstOrFail()
    assert.deepInclude(row, {
      user_id: user.id,
      notebook_id: inbox.id,
      title: 'Plan',
      body: '# Steps',
      status: 'active',
      agent_unread: true,
      revision: 1,
    })
    assert.deepEqual(await revisionsOf(data.id), [
      { revision: 1, author: 'laptop agent', author_kind: 'token', body: '# Steps' },
    ])
    const tags = await db.from('tags').where('user_id', user.id).orderBy('name').select('name')
    assert.deepEqual(
      tags.map((tag) => tag.name),
      ['ideas', 'work']
    )
    await agent.close()
  })

  test('appears on the user devices at the next pull', async ({ client, assert }) => {
    const { user, agent } = await agentSetup()

    const { data } = await callTool(agent, 'create_note', { title: 'From agent' })
    const response = await pullAs(client, user, { include_activity: true })

    const { changes } = response.body() as SyncPullResponse
    const note = changes.find((change) => change.entity === 'notes')
    assert.deepInclude(note!.data, { id: data.id, title: 'From agent', agent_unread: true })
    const activity = changes.find((change) => change.entity === 'agent_activity')
    assert.deepInclude(activity!.data, {
      token_name: 'claude-code',
      tool: 'create_note',
      action: 'write',
      note_id: data.id,
    })
    await agent.close()
  })

  test('places the note in a notebook given by name', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    const projects = await NotebookFactory.merge({ userId: user.id, name: 'Projects' }).create()

    const { data } = await callTool(agent, 'create_note', { title: 'x', notebook: 'projects' })

    assert.equal(data.notebook_id, projects.id)
    await agent.close()
  })

  test('asks for an id when several notebooks share the name', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    await NotebookFactory.merge([
      { userId: user.id, name: 'Ideas' },
      { userId: user.id, name: 'ideas' },
    ]).createMany(2)

    const { data, isError } = await callTool(agent, 'create_note', {
      title: 'x',
      notebook: 'Ideas',
    })

    assert.isTrue(isError)
    assert.equal(data.error, agentErrorCodes.notebookAmbiguous)
    assert.lengthOf(await db.from('notes').where('user_id', user.id), 0)
    await agent.close()
  })

  test('explains what to do when the account has no notebook', async ({ assert }) => {
    const user = await UserFactory.create()
    const token = await createAgentToken(user)
    const agent = await connectAgent(token.secret)

    const { data, isError } = await callTool(agent, 'create_note', { title: 'x' })

    assert.isTrue(isError)
    assert.equal(data.error, agentErrorCodes.noNotebook)
    assert.lengthOf(await activityOf(user.id), 0)
    await agent.close()
  })

  test('rejects invalid arguments before writing', async ({ assert }) => {
    const { user, agent } = await agentSetup()

    const result = await agent.callTool({
      name: 'create_note',
      arguments: { title: 'bad\u0000title', status: 'later' },
    })

    assert.isTrue(result.isError)
    assert.lengthOf(await db.from('notes').where('user_id', user.id), 0)
    await agent.close()
  })
})

test.group('MCP: create_note from a template', (group) => {
  setupHttpGroup(group)

  test('renders the template dates in the user time zone', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    await User.query().where('id', user.id).update({ timeZone: 'Pacific/Kiritimati' })
    const template = await TemplateFactory.merge({
      userId: user.id,
      title: 'Daily',
      body: '---\ntitle: "Day {{date:YYYY-MM-DD}}"\ntags: [daily]\nstatus: active\n---\n<!-- agent: summarize -->\nDate {{date:YYYY-MM-DD}}',
    }).create()
    const expectedDay = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Pacific/Kiritimati',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    const { data } = await callTool(agent, 'create_note', { template: template.id })

    const row = await db.from('notes').where('id', data.id).firstOrFail()
    assert.equal(row.title, `Day ${expectedDay}`)
    assert.equal(row.body, `Date ${expectedDay}`)
    assert.equal(row.status, 'active')
    const read = await callTool(agent, 'read_note', { id: data.id })
    assert.deepEqual(read.data.tags, ['daily'])
    await agent.close()
  })

  test('lets the call override the template and creates its notebook path', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    const template = await TemplateFactory.merge({
      userId: user.id,
      body: '---\nnotebook: [Work, Meetings]\n---\nTemplate body',
    }).create()

    const { data } = await callTool(agent, 'create_note', {
      template: template.id,
      title: 'Kick-off',
    })

    const notebook = await db.from('notebooks').where('id', data.notebook_id).firstOrFail()
    const parent = await db.from('notebooks').where('id', notebook.parent_id).firstOrFail()
    assert.deepEqual([parent.name, notebook.name], ['Work', 'Meetings'])
    const row = await db.from('notes').where('id', data.id).firstOrFail()
    assert.deepEqual([row.title, row.body], ['Kick-off', 'Template body'])
    await agent.close()
  })

  test('refuses a template whose tag outgrows the tag limit', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    const longTag = 't'.repeat(entityFieldLimits.tagName + 1)
    const template = await TemplateFactory.merge({
      userId: user.id,
      body: `---\ntags: [${longTag}]\n---\nBody`,
    }).create()

    const { data, isError } = await callTool(agent, 'create_note', { template: template.id })

    assert.isTrue(isError)
    assert.equal(data.error, agentErrorCodes.fieldTooLong)
    assert.lengthOf(await db.from('notes').where('user_id', user.id), 0)
    assert.lengthOf(await db.from('tags').where('user_id', user.id), 0)
    await agent.close()
  })

  test('lets the call replace a template field over its limit', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    const template = await TemplateFactory.merge({
      userId: user.id,
      body: `---\ntitle: "${'T'.repeat(entityFieldLimits.title + 1)}"\n---\nBody`,
    }).create()

    const { data, isError } = await callTool(agent, 'create_note', {
      template: template.id,
      title: 'Short',
    })

    assert.isFalse(isError)
    const row = await db.from('notes').where('id', data.id).firstOrFail()
    assert.equal(row.title, 'Short')
    await agent.close()
  })

  test('lists templates with their agent instructions', async ({ assert }) => {
    const { user, agent } = await agentSetup()
    await TemplateFactory.merge({
      userId: user.id,
      title: 'Weekly',
      body: '<!-- agent: list the open tasks -->\n# Week',
    }).create()

    const { data } = await callTool(agent, 'list_templates')

    assert.deepEqual(
      data.templates.map((template: { title: string; agent_instructions: string[] }) => [
        template.title,
        template.agent_instructions,
      ]),
      [['Weekly', ['list the open tasks']]]
    )
    await agent.close()
  })
})

test.group('MCP: update_note', (group) => {
  setupHttpGroup(group)

  test('updates a note at its current revision', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      body: 'old',
    }).create()

    const { data, isError } = await callTool(agent, 'update_note', {
      id: note.id,
      base_revision: 1,
      body: 'new',
      status: 'completed',
    })

    assert.isFalse(isError)
    assert.equal(data.revision, 2)
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.deepInclude(row, { body: 'new', status: 'completed', agent_unread: true, revision: 2 })
    assert.deepEqual(await revisionsOf(note.id), [
      { revision: 2, author: 'claude-code', author_kind: 'token', body: 'new' },
    ])
    await agent.close()
  })

  test('refuses a stale base_revision and returns the current version', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      body: 'current',
      revision: 4,
    }).create()

    const { data, isError } = await callTool(agent, 'update_note', {
      id: note.id,
      base_revision: 3,
      body: 'lost',
    })

    assert.isTrue(isError)
    assert.equal(data.error, agentErrorCodes.staleRevision)
    assert.deepInclude(data.current, { id: note.id, body: 'current', revision: 4 })
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.deepInclude(row, { body: 'current', revision: 4, agent_unread: false })
    await agent.close()
  })

  test('replaces the tags of a note', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: inbox.id }).create()
    const old = await TagFactory.merge({ userId: user.id, name: 'old' }).create()
    await NoteTagFactory.merge({ userId: user.id, noteId: note.id, tagId: old.id }).create()

    await callTool(agent, 'update_note', { id: note.id, base_revision: 1, tags: ['fresh'] })

    const read = await callTool(agent, 'read_note', { id: note.id })
    assert.deepEqual(read.data.tags, ['fresh'])
    const oldLink = await db.from('note_tags').where('tag_id', old.id).firstOrFail()
    assert.isNotNull(oldLink.deleted_at)
    await agent.close()
  })

  test('writes nothing when the values are the current ones', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      title: 'Same',
      status: 'active',
    }).create()
    const tag = await TagFactory.merge({ userId: user.id, name: 'kept' }).create()
    await NoteTagFactory.merge({ userId: user.id, noteId: note.id, tagId: tag.id }).create()
    const capture = captureBroadcasts()

    const { data } = await callTool(agent, 'update_note', {
      id: note.id,
      base_revision: 1,
      title: 'Same',
      status: 'active',
      tags: ['kept'],
    })
    await capture.stop()

    assert.equal(data.revision, 1)
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.deepInclude(row, { revision: 1, agent_unread: false })
    assert.deepEqual(await activityOf(user.id), [
      { token_name: 'claude-code', tool: 'update_note', action: 'read', note_id: note.id },
    ])
    assert.notDeepInclude(
      capture.messages.map((message) => message.payload),
      { type: 'changed' }
    )
    await agent.close()
  })

  test('changes only the tags without taking a note revision', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: inbox.id }).create()

    const { data } = await callTool(agent, 'update_note', {
      id: note.id,
      base_revision: 1,
      tags: ['fresh'],
    })

    assert.equal(data.revision, 1)
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.equal(row.revision, 1)
    const activity = await activityOf(user.id)
    assert.deepEqual(
      activity.map((entry) => entry.action),
      ['write']
    )
    await agent.close()
  })
})

test.group('MCP: other note tools', (group) => {
  setupHttpGroup(group)

  test('reads a whole note and records the read', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      title: 'Read me',
      body: 'Full body',
    }).create()

    const { data } = await callTool(agent, 'read_note', { id: note.id })

    assert.deepInclude(data, { id: note.id, title: 'Read me', body: 'Full body', revision: 1 })
    assert.deepEqual(data.notebook, { id: inbox.id, name: 'Inbox' })
    assert.deepEqual(await activityOf(user.id), [
      { token_name: 'claude-code', tool: 'read_note', action: 'read', note_id: note.id },
    ])
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.isFalse(row.agent_unread)
    await agent.close()
  })

  test('appends text on a new line', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      body: 'Line',
    }).create()

    await callTool(agent, 'append_to_note', { id: note.id, text: '- added' })

    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.deepInclude(row, { body: 'Line\n- added', agent_unread: true })
    await agent.close()
  })

  test('sets the status of a note', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      status: 'none',
    }).create()

    await callTool(agent, 'set_status', { id: note.id, status: 'on_hold' })

    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.equal(row.status, 'on_hold')
    await agent.close()
  })

  test('moves a note to the trash, never deleting it', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: inbox.id }).create()

    const { data } = await callTool(agent, 'trash_note', { id: note.id })

    assert.isTrue(data.trashed)
    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.isNotNull(row.trashed_at)
    assert.isNull(row.deleted_at)
    const [activity] = await activityOf(user.id)
    assert.deepEqual(activity, {
      token_name: 'claude-code',
      tool: 'trash_note',
      action: 'trash',
      note_id: note.id,
    })
    await agent.close()
  })

  test('leaves a note already in the trash as it is', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: inbox.id }).create()
    await callTool(agent, 'trash_note', { id: note.id })
    const capture = captureBroadcasts()

    const { data } = await callTool(agent, 'trash_note', { id: note.id })
    await capture.stop()

    assert.equal(data.revision, 2)
    const activity = await activityOf(user.id)
    assert.deepEqual(
      activity.map((entry) => entry.action),
      ['trash', 'read']
    )
    assert.deepEqual(
      capture.messages.map((message) => message.payload),
      [{ type: 'agent_activity', action: 'read', note_id: note.id, token_name: 'claude-code' }]
    )
    await agent.close()
  })

  test('writes nothing when the status is already the one asked', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      status: 'on_hold',
    }).create()

    await callTool(agent, 'set_status', { id: note.id, status: 'on_hold' })

    const row = await db.from('notes').where('id', note.id).firstOrFail()
    assert.deepInclude(row, { revision: 1, agent_unread: false })
    await agent.close()
  })

  test('signals reads and writes to the user open apps', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const note = await NoteFactory.merge({ userId: user.id, notebookId: inbox.id }).create()
    const capture = captureBroadcasts()

    await callTool(agent, 'read_note', { id: note.id })
    await callTool(agent, 'append_to_note', { id: note.id, text: 'x' })
    await capture.stop()

    assert.deepEqual(
      capture.messages.map((message) => [message.channel, message.payload]),
      [
        [
          `users/${user.id}`,
          { type: 'agent_activity', action: 'read', note_id: note.id, token_name: 'claude-code' },
        ],
        [
          `users/${user.id}`,
          { type: 'agent_activity', action: 'write', note_id: note.id, token_name: 'claude-code' },
        ],
        [`users/${user.id}`, { type: 'changed' }],
      ]
    )
    await agent.close()
  })
})

test.group('MCP: notebooks and tags', (group) => {
  setupHttpGroup(group)

  test('creates nested notebooks and renames one', async ({ assert }) => {
    const { agent } = await agentSetup()

    const parent = await callTool(agent, 'create_notebook', { name: 'Work' })
    const child = await callTool(agent, 'create_notebook', { name: 'Specs', parent: 'Work' })
    await callTool(agent, 'rename_notebook', { id: child.data.id, name: 'Designs' })

    const { data } = await callTool(agent, 'list_notebooks')
    assert.deepInclude(data.notebooks, {
      id: child.data.id,
      name: 'Designs',
      parent_id: parent.data.id,
      is_default: false,
    })
    await agent.close()
  })

  test('creates a tag and refuses the same name twice', async ({ assert }) => {
    const { agent } = await agentSetup()

    const created = await callTool(agent, 'create_tag', { name: 'Urgent', color: 'rose' })
    const duplicate = await callTool(agent, 'create_tag', { name: 'urgent' })

    assert.deepInclude(created.data, { name: 'Urgent', color: 'rose' })
    assert.isTrue(duplicate.isError)
    assert.equal(duplicate.data.error, agentErrorCodes.tagNameTaken)
    const { data } = await callTool(agent, 'list_tags')
    assert.lengthOf(data.tags, 1)
    await agent.close()
  })
})

test.group('MCP: search_notes', (group) => {
  setupHttpGroup(group)

  test('finds notes by words of the body, ignoring accents', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const match = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      title: 'Voyage',
      body: 'Réserver le café à Montréal',
    }).create()
    await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      title: 'Other',
      body: 'nothing',
    }).create()

    const { data } = await callTool(agent, 'search_notes', { query: 'cafe montreal' })

    assert.deepEqual(
      data.notes.map((note: { id: string }) => note.id),
      [match.id]
    )
    await agent.close()
  })

  test('finds a title despite a typo', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const match = await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      title: 'Quarterly roadmap',
      body: 'x',
    }).create()

    const { data } = await callTool(agent, 'search_notes', { query: 'Quartely roadmap' })

    assert.include(
      data.notes.map((note: { id: string }) => note.id),
      match.id
    )
    await agent.close()
  })

  test('filters by tag, notebook and status and leaves out the trash', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    const work = await NotebookFactory.merge({ userId: user.id, name: 'Work' }).create()
    const tag = await TagFactory.merge({ userId: user.id, name: 'urgent' }).create()
    const base = { userId: user.id, body: 'budget review' }
    const wanted = await NoteFactory.merge({
      ...base,
      notebookId: work.id,
      status: 'active',
    }).create()
    await NoteTagFactory.merge({ userId: user.id, noteId: wanted.id, tagId: tag.id }).create()
    const untagged = await NoteFactory.merge({
      ...base,
      notebookId: work.id,
      status: 'active',
    }).create()
    const trashed = await NoteFactory.merge({ ...base, notebookId: work.id, status: 'active' })
      .apply('trashed')
      .create()
    await NoteTagFactory.merge({ userId: user.id, noteId: trashed.id, tagId: tag.id }).create()
    await NoteFactory.merge({ ...base, notebookId: inbox.id, status: 'active' }).create()

    const byTag = await callTool(agent, 'search_notes', { query: 'budget', tag: 'URGENT' })
    const byNotebook = await callTool(agent, 'search_notes', {
      query: 'budget',
      notebook: 'Work',
      status: 'active',
    })

    assert.deepEqual(
      byTag.data.notes.map((note: { id: string }) => note.id),
      [wanted.id]
    )
    assert.sameMembers(
      byNotebook.data.notes.map((note: { id: string }) => note.id),
      [wanted.id, untagged.id]
    )
    await agent.close()
  })

  test('caps the number of results', async ({ assert }) => {
    const { user, inbox, agent } = await agentSetup()
    await NoteFactory.merge({
      userId: user.id,
      notebookId: inbox.id,
      body: 'same words',
    }).createMany(3)

    const { data } = await callTool(agent, 'search_notes', { query: 'same', limit: 2 })

    assert.lengthOf(data.notes, 2)
    await agent.close()
  })
})
