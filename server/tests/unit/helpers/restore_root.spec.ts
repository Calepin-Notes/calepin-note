import { test } from '@japa/runner'
import { isUnsafeRestoreRoot } from '#helpers/restore_root'

const appRoot = '/app/server'
const backupDir = '/backups'
const protectedPaths = [appRoot, backupDir]

test.group('isUnsafeRestoreRoot', () => {
  test('refuses the app directory itself', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/app/server', protectedPaths))
  })

  test('refuses the app directory written with a trailing slash or dots', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/app/server/', protectedPaths))
    assert.isTrue(isUnsafeRestoreRoot('/app/server/storage/..', protectedPaths))
  })

  test('refuses an ancestor of the app directory', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/app', protectedPaths))
  })

  test('refuses the filesystem root', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/', []))
  })

  test('refuses the backup directory itself', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/backups', protectedPaths))
  })

  test('refuses an ancestor of the backup directory', ({ assert }) => {
    assert.isTrue(
      isUnsafeRestoreRoot('/app/server/storage', [appRoot, '/app/server/storage/backups'])
    )
  })

  test('accepts a directory inside the app', ({ assert }) => {
    assert.isFalse(isUnsafeRestoreRoot('/app/server/storage/attachments', protectedPaths))
  })

  test('accepts a directory next to the backups', ({ assert }) => {
    assert.isFalse(
      isUnsafeRestoreRoot('/app/server/storage/attachments', [
        appRoot,
        '/app/server/storage/backups',
      ])
    )
  })

  test('accepts a directory outside the protected paths', ({ assert }) => {
    assert.isFalse(isUnsafeRestoreRoot('/data/attachments', protectedPaths))
  })

  test('accepts a sibling whose name starts like a protected path', ({ assert }) => {
    assert.isFalse(isUnsafeRestoreRoot('/app/server-data', protectedPaths))
    assert.isFalse(isUnsafeRestoreRoot('/backups-old', protectedPaths))
  })
})
