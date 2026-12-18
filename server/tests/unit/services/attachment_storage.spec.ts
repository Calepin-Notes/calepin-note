import { test } from '@japa/runner'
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
