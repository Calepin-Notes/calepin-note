import { test } from '@japa/runner'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import env from '#start/env'
import User from '#models/user'
import BackupService, { attachmentsFile, databaseFile } from '#services/backup_service'
import AttachmentStorage from '#services/attachment_storage'
import BackupRestore from '#commands/backup_restore'
import BackupRun from '#commands/backup_run'
import { BackupCommandError, BackupNotFoundError } from '#exceptions/backup_errors'
import { UserFactory } from '#database/factories/user_factory'
import { seedAccountData } from '#tests/utils/account_deletion'
import { backupToolsMissing } from '#tests/utils/backups'
import { truncateDb } from '#tests/utils/db'

/** The tools run for real: without them (or too old), the group is skipped. */
const missing = await backupToolsMissing()

/** The off-site remote of the tests: a local rclone remote, no network. */
const remoteName = 'calepintest'

test.group('BackupService', (group) => {
  let backupDir = ''
  let remoteDir = ''

  group.tap((t) => t.skip(missing !== null, missing ?? undefined))
  group.each.setup(async () => {
    await truncateDb()
    backupDir = await mkdtemp(join(tmpdir(), 'calepin-backups-'))
    remoteDir = await mkdtemp(join(tmpdir(), 'calepin-offsite-'))
    env.set('BACKUP_DIR', backupDir)
    process.env[`RCLONE_CONFIG_${remoteName.toUpperCase()}_TYPE`] = 'local'
    return async () => {
      env.set('BACKUP_DIR', '')
      env.set('BACKUP_RCLONE_REMOTE', '')
      await rm(backupDir, { recursive: true, force: true })
      await rm(remoteDir, { recursive: true, force: true })
      await truncateDb()
    }
  })

  test('restores the accounts, notes and attachment files of a backup', async ({ assert }) => {
    const user = await UserFactory.create()
    const attachmentId = await seedAccountData(user)
    const backups = await app.container.make(BackupService)
    const storage = await app.container.make(AttachmentStorage)
    const name = await backups.create()
    await user.delete()
    await storage.removeUser(user.id)

    await backups.restore(name)

    assert.isNotNull(await User.find(user.id))
    assert.isTrue(await storage.exists(user.id, attachmentId))
  })

  test('writes the database and the files in a directory named after its time', async ({
    assert,
  }) => {
    const backups = await app.container.make(BackupService)

    const name = await backups.create(new Date('2026-12-18T01:30:00Z'))

    assert.equal(name, '2026-12-18T013000Z')
    assert.sameMembers(await readdir(join(backupDir, name)), [databaseFile, attachmentsFile])
    assert.deepEqual(await backups.list(), [name])
  })

  test('removes the leftovers of an interrupted run', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    await writeFile(join(backupDir, '.2026-12-17T013000Z.tmp'), '')

    const name = await backups.create()

    assert.deepEqual(await readdir(backupDir), [name])
  })

  test('refuses a damaged backup before erasing anything', async ({ assert }) => {
    const user = await UserFactory.create()
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    await writeFile(join(backupDir, name, databaseFile), 'not a dump')
    const later = await UserFactory.create()

    const error = await backups.restore(name).catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupCommandError)
    assert.isNotNull(await User.find(user.id))
    assert.isNotNull(await User.find(later.id))
  })

  test('an unknown name is not a backup', async ({ assert }) => {
    const backups = await app.container.make(BackupService)

    const error = await backups.restore('../../etc').catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupNotFoundError)
  })

  test('rotates the local backups beyond the retention', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    for (let day = 1; day <= 9; day++) {
      await backups.create(new Date(`2026-12-${String(day).padStart(2, '0')}T01:30:00Z`))
    }

    const { removed } = await backups.rotate()

    // 2026-12-06 is a Sunday: kept with the 7 most recent (3 to 9).
    assert.deepEqual(removed, ['2026-12-02T013000Z', '2026-12-01T013000Z'])
    assert.lengthOf(await backups.list(), 7)
  })

  test('copies a backup off-site and removes there what the rotation removed', async ({
    assert,
  }) => {
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)
    const backups = await app.container.make(BackupService)
    const old = await backups.create(new Date('2026-12-01T01:30:00Z'))
    await backups.offsite(old)
    const name = await backups.create(new Date('2026-12-02T01:30:00Z'))

    const copied = await backups.offsite(name, [old])

    assert.isTrue(copied)
    assert.deepEqual(await backups.listRemote(), [name])
    assert.sameMembers(await readdir(join(remoteDir, name)), [databaseFile, attachmentsFile])
  })

  test('restores a backup fetched from off-site', async ({ assert }) => {
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)
    const user = await UserFactory.create()
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    await backups.offsite(name)
    await rm(join(backupDir, name), { recursive: true })
    await user.delete()

    await backups.restore(name, { fromRemote: true })

    assert.isNotNull(await User.find(user.id))
  })

  test('copies nothing off-site without a remote', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    const name = await backups.create()

    assert.isFalse(await backups.offsite(name))
  })
})

test.group('backup commands', (group) => {
  let backupDir = ''

  group.tap((t) => t.skip(missing !== null, missing ?? undefined))
  group.each.setup(async () => {
    await truncateDb()
    backupDir = await mkdtemp(join(tmpdir(), 'calepin-backups-'))
    env.set('BACKUP_DIR', backupDir)
    ace.ui.switchMode('raw')
    return async () => {
      ace.ui.switchMode('normal')
      env.set('BACKUP_DIR', '')
      await rm(backupDir, { recursive: true, force: true })
    }
  })

  test('backup:run takes a backup', async ({ assert }) => {
    const command = await ace.create(BackupRun, [])

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Backup \S+ created/)
    assert.lengthOf(await readdir(backupDir), 1)
  })

  test('backup:restore asks first and restores nothing when refused', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    const later = await UserFactory.create()
    const command = await ace.create(BackupRestore, [name])
    command.prompt
      .trap(
        `Replace every note, account and attachment with backup ${name}? Stop the app and the worker first.`
      )
      .reject()

    await command.exec()

    command.assertFailed()
    assert.isNotNull(await User.find(later.id))
  })

  test('backup:restore --force restores the backup', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    const later = await UserFactory.create()
    const command = await ace.create(BackupRestore, [name, '--force'])

    await command.exec()

    command.assertSucceeded()
    assert.isNull(await User.find(later.id))
  })
})
