import { test } from '@japa/runner'
import { isUnsafeRestoreRoot } from '#helpers/restore_root'

const appRoot = '/app/server'

test.group('isUnsafeRestoreRoot', () => {
  test('refuses the app directory itself', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/app/server', appRoot))
  })

  test('refuses the app directory written with a trailing slash or dots', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/app/server/', appRoot))
    assert.isTrue(isUnsafeRestoreRoot('/app/server/storage/..', appRoot))
  })

  test('refuses an ancestor of the app directory', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/app', appRoot))
  })

  test('refuses the filesystem root', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/', '/srv/other'))
  })

  test('accepts a directory inside the app', ({ assert }) => {
    assert.isFalse(isUnsafeRestoreRoot('/app/server/storage/attachments', appRoot))
  })

  test('accepts a directory outside the app', ({ assert }) => {
    assert.isFalse(isUnsafeRestoreRoot('/data/attachments', appRoot))
  })

  test('accepts a sibling whose name starts like the app directory', ({ assert }) => {
    assert.isFalse(isUnsafeRestoreRoot('/app/server-data', appRoot))
  })
})
