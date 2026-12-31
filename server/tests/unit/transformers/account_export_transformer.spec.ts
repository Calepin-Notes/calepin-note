import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import PlanService from '#services/plan_service'
import { AccessToken } from '@adonisjs/auth/access_tokens'
import { Secret } from '@adonisjs/core/helpers'
import AccountExportTransformer from '#transformers/account_export_transformer'
import type { AccountExportSource } from '#types/account_export'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { AssistantPromptFactory } from '#database/factories/assistant_prompt_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'
import { savedSyncedAttributes } from '#tests/utils/sync'

const tokenSecret = 'cpn_secret-value-never-exported'
const tokenHash = 'stored-hash-value-never-exported'

function accessToken(userId: string) {
  return new AccessToken({
    identifier: 12,
    tokenableId: userId,
    type: 'auth_token',
    hash: tokenHash,
    name: 'claude-code',
    abilities: ['read'],
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    lastUsedAt: null,
    expiresAt: null,
    secret: new Secret(tokenSecret),
    prefix: 'cpn_',
  })
}

async function source(): Promise<AccountExportSource> {
  const createdAt = DateTime.fromISO('2026-03-04T05:06:07.089Z', { zone: 'utc' })
  const user = await UserFactory.apply('withTwoFactor').merge({ createdAt }).make()
  const synced = savedSyncedAttributes(user.id)
  const notebook = await NotebookFactory.merge(synced).make()
  const note = await NoteFactory.merge({ ...synced, notebookId: notebook.id }).make()
  const tag = await TagFactory.merge(synced).make()
  const revision = await NoteRevisionFactory.merge({
    userId: user.id,
    noteId: note.id,
    createdAt,
  }).make()
  const activity = await AgentActivityFactory.merge({
    userId: user.id,
    syncSeq: 9,
    createdAt,
  }).make()
  return {
    user,
    notebooks: [notebook],
    notes: [note],
    tags: [tag],
    noteTags: [await NoteTagFactory.merge({ ...synced, noteId: note.id, tagId: tag.id }).make()],
    templates: [await TemplateFactory.merge(synced).make()],
    assistantPrompts: [await AssistantPromptFactory.merge(synced).make()],
    attachments: [await AttachmentFactory.merge({ ...synced, noteId: note.id }).make()],
    revisions: [revision],
    sharedNotes: [await SharedNoteFactory.merge({ ...synced, noteId: note.id }).make()],
    accessTokens: [accessToken(user.id)],
    agentActivity: [activity],
  }
}

let plans: PlanService

test.group('AccountExportTransformer', (group) => {
  group.setup(async () => {
    plans = await app.container.make(PlanService)
  })
  test('lists every part of the account in its wire shape', async ({ assert }) => {
    const input = await source()

    const output = new AccountExportTransformer(input).toObject(plans)

    assert.deepEqual(Object.keys(output).sort(), [
      'access_tokens',
      'agent_activity',
      'assistant_prompts',
      'attachments',
      'note_tags',
      'notebooks',
      'notes',
      'profile',
      'revisions',
      'shared_links',
      'tags',
      'templates',
    ])
    assert.equal(output.profile.id, input.user.id)
    assert.equal(output.notes[0]!.id, input.notes[0]!.id)
    assert.equal(output.notes[0]!.body, input.notes[0]!.body)
    assert.equal(output.assistant_prompts[0]!.name, input.assistantPrompts[0]!.name)
    assert.equal(output.revisions[0]!.body, input.revisions[0]!.body)
    assert.equal(output.shared_links[0]!.public_slug, input.sharedNotes[0]!.publicSlug)
    assert.equal(output.agent_activity[0]!.tool, input.agentActivity[0]!.tool)
  })

  test('keeps the name, ability and dates of an MCP token only', async ({ assert }) => {
    const output = new AccountExportTransformer(await source()).toObject(plans)

    assert.deepEqual(output.access_tokens, [
      {
        name: 'claude-code',
        ability: 'read',
        created_at: '2026-12-01T10:00:00.000Z',
        last_used_at: null,
      },
    ])
  })

  test('carries no secret of the account', async ({ assert }) => {
    const input = await source()

    const json = JSON.stringify(new AccountExportTransformer(input).toObject(plans))

    for (const key of [
      'password',
      'totp_secret',
      'totpSecret',
      'totp_last_step',
      'recovery_codes',
      'recoveryCodes',
      'hash',
      'token_hash',
      'secret',
    ]) {
      assert.notInclude(json, `"${key}"`)
    }
    assert.notInclude(json, input.user.password)
    assert.notInclude(json, input.user.totpSecret!)
    input.user.recoveryCodes!.forEach((code) => assert.notInclude(json, code))
    assert.notInclude(json, tokenHash)
    assert.notInclude(json, tokenSecret)
  })
})
