import { test } from '@japa/runner'
import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isUnsafeRestoreRoot, isWithin, resolveRealPath } from '#helpers/restore_root'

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
    assert.isTrue(isUnsafeRestoreRoot('/', protectedPaths))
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

  test('refuses a root holding a protected path whose name starts with two dots', ({ assert }) => {
    assert.isTrue(isUnsafeRestoreRoot('/srv/app', ['/srv/app/..foo']))
  })
})

test.group('isWithin', () => {
  test('accepts the directory itself and what lies under it', ({ assert }) => {
    assert.isTrue(isWithin('/data', '/data'))
    assert.isTrue(isWithin('/data/attachments/backups', '/data/attachments'))
    assert.isTrue(isWithin('/data/..backups', '/data'))
  })

  test('refuses a parent, a sibling and a name that only starts the same', ({ assert }) => {
    assert.isFalse(isWithin('/data', '/data/attachments'))
    assert.isFalse(isWithin('/data/backups', '/data/attachments'))
    assert.isFalse(isWithin('/data/attachments-backups', '/data/attachments'))
  })
})

test.group('resolveRealPath', (group) => {
  let directory = ''

  group.each.setup(async () => {
    directory = await realpath(await mkdtemp(join(tmpdir(), 'calepin-realpath-')))
    return () => rm(directory, { recursive: true, force: true })
  })

  test('follows a symbolic link to its target', async ({ assert }) => {
    const target = join(directory, 'target')
    await mkdir(target)
    await symlink(target, join(directory, 'link'))

    assert.equal(await resolveRealPath(join(directory, 'link')), target)
  })

  test('resolves a missing path under the real path of its parent', async ({ assert }) => {
    const target = join(directory, 'target')
    await mkdir(target)
    await symlink(target, join(directory, 'link'))

    assert.equal(
      await resolveRealPath(join(directory, 'link', 'missing', 'child')),
      join(target, 'missing', 'child')
    )
  })
})
