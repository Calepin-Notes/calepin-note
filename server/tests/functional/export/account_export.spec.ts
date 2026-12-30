import { test } from '@japa/runner'
import { brand, formatIsoDay } from '@calepin/shared'
import { accountExportWindow, apiRateLimits } from '#start/limiter'
import User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiter } from '#tests/utils/sync'
import {
  archiveBytes,
  entryText,
  exportAs,
  exportEntriesAs,
  manifestOf,
  seedExportableAccount,
  unzip,
} from '#tests/utils/account_export'
import {
  DEFAULT_TEST_RECOVERY_CODES,
  DEFAULT_TEST_TOTP_SECRET,
  UserFactory,
} from '#database/factories/user_factory'

test.group('Account export: GET /api/export', (group) => {
  setupHttpGroup(group)

  test('downloads the whole account as a ZIP', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const seeded = await seedExportableAccount(user)

    const response = await exportAs(client, user)

    response.assertStatus(200)
    response.assertHeader('content-type', 'application/zip')
    response.assertHeader(
      'content-disposition',
      `attachment; filename="${brand.slug}-account-${formatIsoDay(new Date())}.zip"`
    )
    const entries = unzip(archiveBytes(response))
    const attachmentPath = `attachments/${seeded.attachmentId}/shot.png`
    assert.sameMembers(Object.keys(entries), [
      'notes/',
      'notes/Work/',
      'notes/Work/Plan.md',
      attachmentPath,
      'account.json',
    ])
    assert.include(entryText(entries, 'notes/Work/Plan.md'), `id: "${seeded.noteId}"`)
    assert.isTrue(entryText(entries, 'notes/Work/Plan.md').endsWith('---\n\n# Goals\n'))
    assert.deepEqual(Buffer.from(entries[attachmentPath]!), seeded.attachmentBytes)
  })

  test('describes the account in account.json', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const seeded = await seedExportableAccount(user)

    const manifest = manifestOf(await exportEntriesAs(client, user))

    assert.equal(manifest.format, 'calepin-account-export')
    assert.equal(manifest.profile.email, user.email)
    assert.deepEqual(
      manifest.notebooks.map((notebook) => notebook.name),
      ['Work']
    )
    assert.deepEqual(
      manifest.notes.map((note) => note.path),
      ['notes/Work/Plan.md']
    )
    assert.deepEqual(
      manifest.tags.map((tag) => tag.name),
      ['idea']
    )
    assert.deepEqual(
      manifest.templates.map((template) => template.title),
      ['Daily']
    )
    assert.deepEqual(
      manifest.assistant_prompts.map((prompt) => prompt.name),
      ['Translate']
    )
    assert.deepEqual(
      manifest.revisions.map((revision) => revision.body),
      ['v1']
    )
    assert.lengthOf(manifest.shared_links, 1)
    assert.deepEqual(
      manifest.access_tokens.map((token) => token.name),
      [seeded.tokenName]
    )
    assert.deepEqual(
      manifest.agent_activity.map((activity) => activity.token_name),
      [seeded.tokenName]
    )
  })

  test('leaves out trashed notes, like the offline export', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const seeded = await seedExportableAccount(user)

    const entries = await exportEntriesAs(client, user)

    const text = Object.keys(entries)
      .filter((path) => path.endsWith('.md'))
      .map((path) => entryText(entries, path))
      .join('\n')
    assert.notInclude(text, seeded.trashedNoteId)
    assert.notInclude(entryText(entries, 'account.json'), seeded.trashedNoteId)
  })

  test('carries no secret of the account', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    await seedExportableAccount(user)
    const stored = await User.findOrFail(user.id)

    const json = entryText(await exportEntriesAs(client, user), 'account.json')

    assert.isTrue(JSON.parse(json).profile.two_factor_enabled)
    for (const key of [
      'password',
      'totp_secret',
      'recovery_codes',
      'hash',
      'token_hash',
      'session',
    ]) {
      assert.notInclude(json, `"${key}"`)
    }
    assert.notInclude(json, stored.password)
    assert.notInclude(json, stored.totpSecret!)
    assert.notInclude(json, DEFAULT_TEST_TOTP_SECRET)
    stored.recoveryCodes!.forEach((code) => assert.notInclude(json, code))
    DEFAULT_TEST_RECOVERY_CODES.forEach((code) => assert.notInclude(json, code))
  })

  test('requires a session', async ({ client }) => {
    const response = await client.get('/api/export')

    response.assertStatus(401)
  })

  test("never exports another account's notes or files", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const alices = await seedExportableAccount(alice!, 1)
    await seedExportableAccount(bob!, 2)

    const entries = await exportEntriesAs(client, bob!)

    const everything = Object.keys(entries)
      .map((path) => `${path}\n${Buffer.from(entries[path]!).toString('latin1')}`)
      .join('\n')
    assert.notInclude(everything, alices.noteId)
    assert.notInclude(everything, alices.attachmentId)
    assert.notInclude(everything, alice!.id)
    assert.notInclude(everything, alice!.email)
    assert.notInclude(everything, alices.attachmentBytes.toString('latin1'))
  })

  test('is rate limited per account', async ({ client }) => {
    const user = await UserFactory.create()
    await exhaustLimiter({
      name: 'account_export',
      key: `user:${user.id}`,
      limit: apiRateLimits.accountExportsPerHour,
      duration: accountExportWindow,
    })

    const response = await client.get('/api/export').loginAs(user)

    response.assertStatus(429)
  })

  test('answers 429 once the hourly exports are used up', async ({ client }) => {
    const user = await UserFactory.create()
    for (let count = 0; count < apiRateLimits.accountExportsPerHour; count += 1) {
      const response = await exportAs(client, user)
      response.assertStatus(200)
    }

    const response = await client.get('/api/export').loginAs(user)

    response.assertStatus(429)
  })
})
