import { test } from '@japa/runner'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import AttachmentStorage from '#services/attachment_storage'

test.group('AttachmentStorage root', (group) => {
  let suiteAttachmentsDir: string | undefined

  group.each.setup(() => {
    suiteAttachmentsDir = env.get('ATTACHMENTS_DIR')
    return () => env.set('ATTACHMENTS_DIR', suiteAttachmentsDir ?? '')
  })

  test('falls back to storage/attachments when ATTACHMENTS_DIR is empty', ({ assert }) => {
    env.set('ATTACHMENTS_DIR', '')

    assert.equal(new AttachmentStorage().root, app.makePath('storage/attachments'))
  })

  test('resolves a relative ATTACHMENTS_DIR from the server directory', ({ assert }) => {
    env.set('ATTACHMENTS_DIR', 'data/files')

    assert.equal(new AttachmentStorage().root, app.makePath('data/files'))
  })

  test('keeps an absolute ATTACHMENTS_DIR as written', ({ assert }) => {
    env.set('ATTACHMENTS_DIR', '/data/attachments')

    assert.equal(new AttachmentStorage().root, '/data/attachments')
  })
})

test.group('AttachmentStorage listing', () => {
  test('lists the files of a user, temporary ones without an id, and nothing else', async ({
    assert,
  }) => {
    const storage = new AttachmentStorage()
    const [userId, id] = [uuidv7(), uuidv7()]
    await storage.write(userId, id, Buffer.from('x'))
    const temporary = `.${id}.${uuidv7()}.tmp`
    await writeFile(join(storage.root, userId, temporary), 'x')
    await writeFile(join(storage.root, userId, 'README.txt'), 'x')

    const files = await storage.list(userId)

    assert.sameDeepMembers(
      files.map((file) => ({ name: file.name, id: file.id })),
      [
        { name: id, id },
        { name: temporary, id: null },
      ]
    )
  })

  test('has no file for a user without a directory', async ({ assert }) => {
    assert.deepEqual(await new AttachmentStorage().list(uuidv7()), [])
  })

  test('gives the users with a directory, whatever else lies in the root', async ({ assert }) => {
    const storage = new AttachmentStorage()
    const userId = uuidv7()
    await storage.write(userId, uuidv7(), Buffer.from('x'))
    await mkdir(join(storage.root, 'lost+found'), { recursive: true })

    const ids = await storage.userIds()

    assert.include(ids, userId)
    assert.notInclude(ids, 'lost+found')
  })

  test('refuses to remove a name that is not one of its files', async ({ assert }) => {
    const storage = new AttachmentStorage()

    await assert.rejects(() => storage.removeFile(uuidv7(), '../other'), TypeError)
  })
})
