import { test } from '@japa/runner'
import { mkdir, mkdtemp, readdir, rm, symlink, truncate, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import env from '#start/env'
import User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import BackupService, {
  attachmentsFile,
  databaseFile,
  lateAttachmentsFile,
} from '#services/backup_service'
import AttachmentStorage from '#services/attachment_storage'
import BackupRestore from '#commands/backup_restore'
import BackupRun from '#commands/backup_run'
import {
  BackupCommandError,
  BackupNotFoundError,
  BackupInsideAttachmentsError,
  BackupUnsafeRootError,
} from '#exceptions/backup_errors'
import { UserFactory } from '#database/factories/user_factory'
import { seedAccountData } from '#tests/utils/account_deletion'
import { backupToolsMissing, emptyArchive } from '#tests/utils/backups'
import { truncateDb } from '#tests/utils/db'

/** The tools run for real: without them (or too old), the group is skipped. */
const missing = await backupToolsMissing()

/** The off-site remote of the tests: a local rclone remote, no network. */
const remoteName = 'calepintest'

test.group('BackupService', (group) => {
  let backupDir = ''
  let remoteDir = ''
  let attachmentsDir = ''
  /** The suite's own throw-away directory (tests/bootstrap.ts), put back after each test. */
  let suiteAttachmentsDir: string | undefined
  /** The suite's own values (usually unset), put back after each test. */
  let suiteBackupDir: string | undefined
  let suiteRemote: string | undefined

  group.tap((t) => t.skip(missing !== null, missing ?? undefined))
  group.each.setup(async () => {
    await truncateDb()
    backupDir = await mkdtemp(join(tmpdir(), 'calepin-backups-'))
    remoteDir = await mkdtemp(join(tmpdir(), 'calepin-offsite-'))
    attachmentsDir = await mkdtemp(join(tmpdir(), 'calepin-attachments-'))
    suiteAttachmentsDir = env.get('ATTACHMENTS_DIR')
    suiteBackupDir = env.get('BACKUP_DIR')
    suiteRemote = env.get('BACKUP_RCLONE_REMOTE')
    env.set('BACKUP_DIR', backupDir)
    env.set('ATTACHMENTS_DIR', attachmentsDir)
    process.env[`RCLONE_CONFIG_${remoteName.toUpperCase()}_TYPE`] = 'local'
    return async () => {
      env.set('BACKUP_DIR', suiteBackupDir ?? '')
      env.set('BACKUP_RCLONE_REMOTE', suiteRemote ?? '')
      env.set('ATTACHMENTS_DIR', suiteAttachmentsDir!)
      await rm(backupDir, { recursive: true, force: true })
      await rm(remoteDir, { recursive: true, force: true })
      await rm(attachmentsDir, { recursive: true, force: true })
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

  test('refuses to write the backups among the attachment files', async ({ assert }) => {
    const inside = join(attachmentsDir, 'backups')
    env.set('BACKUP_DIR', inside)
    const backups = await app.container.make(BackupService)

    const error = await backups.create().catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupInsideAttachmentsError)
    assert.include((error as Error).message, `BACKUP_DIR (${inside})`)
    assert.include((error as Error).message, `ATTACHMENTS_DIR (${attachmentsDir})`)
    assert.deepEqual(await readdir(attachmentsDir), [])
  })

  test('refuses the attachments directory itself as backup directory', async ({ assert }) => {
    env.set('BACKUP_DIR', attachmentsDir)
    const backups = await app.container.make(BackupService)

    const error = await backups.create().catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupInsideAttachmentsError)
    assert.deepEqual(await readdir(attachmentsDir), [])
  })

  test('refuses a backup directory that links into the attachment files', async ({ assert }) => {
    const link = join(backupDir, 'link')
    await symlink(attachmentsDir, link)
    env.set('BACKUP_DIR', join(link, 'backups'))
    const backups = await app.container.make(BackupService)

    const error = await backups.create().catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupInsideAttachmentsError)
    assert.deepEqual(await readdir(attachmentsDir), [])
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

  test('refuses to restore attachments into the app directory', async ({ assert }) => {
    const user = await UserFactory.create()
    const backups = await app.container.make(BackupService)
    env.set('ATTACHMENTS_DIR', app.makePath())

    // An unknown name: should the guard ever fail, the restore stops at the
    // name instead of emptying the app directory.
    const error = await backups.restore('2000-01-01T00-00-00Z').catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupUnsafeRootError)
    assert.isNotNull(await User.find(user.id))
  })

  test('refuses an ancestor of the app directory as attachments root', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    env.set('ATTACHMENTS_DIR', app.makePath('..'))

    const error = await backups.restore('2000-01-01T00-00-00Z').catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupUnsafeRootError)
  })

  test('refuses an attachments root that holds the backups', async ({ assert }) => {
    // The backups under the test's own attachments directory: should the
    // guard ever fail, only these temporary directories are emptied.
    env.set('BACKUP_DIR', join(attachmentsDir, 'backups'))
    // The backup is written with the files next to it: `tar` fails now and
    // then when it archives the directory it is writing into (issue #397).
    env.set('ATTACHMENTS_DIR', join(attachmentsDir, 'files'))
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    env.set('ATTACHMENTS_DIR', attachmentsDir)

    const error = await backups.restore(name).catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupUnsafeRootError)
    assert.deepEqual(await backups.list(), [name])
  })

  test('refuses an attachments root that links to the backups', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    const link = join(attachmentsDir, 'link')
    await symlink(backupDir, link)
    env.set('ATTACHMENTS_DIR', link)

    const error = await backups.restore(name).catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupUnsafeRootError)
    assert.deepEqual(await backups.list(), [name])
  })

  test('refuses an unsafe root before fetching anything from off-site', async ({ assert }) => {
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    await backups.offsite()
    await rm(join(backupDir, name), { recursive: true })
    env.set('ATTACHMENTS_DIR', app.makePath())

    const error = await backups
      .restore(name, { fromRemote: true })
      .catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupUnsafeRootError)
    assert.deepEqual(await readdir(backupDir), [])
  })

  test('an unknown name is not a backup', async ({ assert }) => {
    const backups = await app.container.make(BackupService)

    const error = await backups.restore('../../etc').catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupNotFoundError)
  })

  test('refuses a truncated dump before erasing anything', async ({ assert }) => {
    const user = await UserFactory.create()
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    const dump = join(backupDir, name, databaseFile)
    await truncate(dump, 2000)
    const later = await UserFactory.create()

    const error = await backups.restore(name).catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupCommandError)
    assert.isNotNull(await User.find(user.id))
    assert.isNotNull(await User.find(later.id))
  })

  test('keeps the database and the files when the file archive is damaged', async ({ assert }) => {
    const user = await UserFactory.create()
    const attachmentId = await seedAccountData(user)
    const backups = await app.container.make(BackupService)
    const storage = await app.container.make(AttachmentStorage)
    const name = await backups.create()
    await writeFile(join(backupDir, name, attachmentsFile), 'not an archive')
    const later = await UserFactory.create()

    const error = await backups.restore(name).catch((failure: unknown) => failure)

    assert.instanceOf(error, BackupCommandError)
    assert.isNotNull(await User.find(later.id))
    assert.isTrue(await storage.exists(user.id, attachmentId))
    assert.deepEqual(await readdir(attachmentsDir), [user.id])
  })

  test('drops the tables of later migrations, so they apply again', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    await db.rawQuery('CREATE TABLE later_feature (id integer)')

    await backups.restore(name)

    const { rows } = await db.rawQuery("SELECT to_regclass('public.later_feature') AS later")
    assert.isNull(rows[0].later)
  })

  test('leaves out the queue jobs and schedules', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    await db.table('queue_schedules').insert({
      id: 'backup-test',
      name: 'BackupDatabase',
      payload: '{}',
      cron_expression: '30 2 * * *',
      timezone: 'UTC',
      status: 'active',
      run_count: 0,
      created_at: Date.now(),
    })
    const name = await backups.create()

    await backups.restore(name)

    assert.lengthOf(await db.from('queue_schedules'), 0)
  })

  test('also restores the files written while the database was dumped', async ({ assert }) => {
    const user = await UserFactory.create()
    const attachmentId = await seedAccountData(user)
    const backups = await app.container.make(BackupService)
    const storage = await app.container.make(AttachmentStorage)
    const name = await backups.create()
    // As if the file had come after the first archive: only the late one has it.
    await emptyArchive(join(backupDir, name, attachmentsFile))
    await storage.removeUser(user.id)

    await backups.restore(name)

    assert.include(await readdir(join(backupDir, name)), lateAttachmentsFile)
    assert.isTrue(await storage.exists(user.id, attachmentId))
  })

  test('has no late archive when no file changed during the backup', async ({ assert }) => {
    const old = new Date('2026-01-01T00:00:00Z')
    await mkdir(join(attachmentsDir, 'old'))
    await writeFile(join(attachmentsDir, 'old', 'file'), 'bytes')
    await utimes(join(attachmentsDir, 'old', 'file'), old, old)
    const backups = await app.container.make(BackupService)

    const name = await backups.create()

    assert.sameMembers(await readdir(join(backupDir, name)), [databaseFile, attachmentsFile])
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

  test('copies the local backups off-site, those an earlier run missed included', async ({
    assert,
  }) => {
    const backups = await app.container.make(BackupService)
    const missed = await backups.create(new Date('2026-12-01T01:30:00Z'))
    const name = await backups.create(new Date('2026-12-02T01:30:00Z'))
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)

    const outcome = await backups.offsite()

    assert.deepEqual(outcome, { copied: [missed, name], removed: [], failed: [] })
    assert.deepEqual(await backups.listRemote(), [name, missed])
    assert.sameMembers(await readdir(join(remoteDir, name)), [databaseFile, attachmentsFile])
  })

  test('applies the retention to the off-site backups themselves', async ({ assert }) => {
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)
    const backups = await app.container.make(BackupService)
    for (let day = 1; day <= 9; day++) {
      const name = await backups.create(new Date(`2026-12-0${day}T01:30:00Z`))
      await backups.offsite()
      await rm(join(backupDir, name), { recursive: true })
    }

    const remote = await backups.listRemote()

    // Removed there although the local copies went long ago: 2026-12-06 is a Sunday.
    assert.lengthOf(remote, 7)
    assert.notIncludeMembers(remote, ['2026-12-01T013000Z', '2026-12-02T013000Z'])
  })

  test('an empty local directory removes nothing off-site', async ({ assert }) => {
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    await backups.offsite()
    await rm(join(backupDir, name), { recursive: true })

    const outcome = await backups.offsite()

    assert.deepEqual(outcome, { copied: [], removed: [], failed: [] })
    assert.deepEqual(await backups.listRemote(), [name])
  })

  test('restores a backup fetched from off-site', async ({ assert }) => {
    env.set('BACKUP_RCLONE_REMOTE', `${remoteName}:${remoteDir}`)
    const user = await UserFactory.create()
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    await backups.offsite()
    await rm(join(backupDir, name), { recursive: true })
    await user.delete()

    await backups.restore(name, { fromRemote: true })

    assert.isNotNull(await User.find(user.id))
  })

  test('copies nothing off-site without a remote', async ({ assert }) => {
    const backups = await app.container.make(BackupService)

    await backups.create()

    assert.isNull(await backups.offsite())
  })
})

test.group('backup commands', (group) => {
  let backupDir = ''
  let suiteBackupDir: string | undefined
  let suiteAttachmentsDir: string | undefined

  group.tap((t) => t.skip(missing !== null, missing ?? undefined))
  group.each.setup(async () => {
    await truncateDb()
    backupDir = await mkdtemp(join(tmpdir(), 'calepin-backups-'))
    suiteBackupDir = env.get('BACKUP_DIR')
    suiteAttachmentsDir = env.get('ATTACHMENTS_DIR')
    env.set('BACKUP_DIR', backupDir)
    ace.ui.switchMode('raw')
    return async () => {
      ace.ui.switchMode('normal')
      env.set('BACKUP_DIR', suiteBackupDir ?? '')
      env.set('ATTACHMENTS_DIR', suiteAttachmentsDir!)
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

  test('backup:run reports a backup directory among the attachment files and fails', async () => {
    env.set('ATTACHMENTS_DIR', backupDir)
    env.set('BACKUP_DIR', join(backupDir, 'backups'))
    const command = await ace.create(BackupRun, [])

    await command.exec()

    command.assertFailed()
    command.assertLogMatches(/Refusing to back up/)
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

  test('backup:restore reports an unsafe attachments root and fails', async ({ assert }) => {
    const backups = await app.container.make(BackupService)
    const name = await backups.create()
    const user = await UserFactory.create()
    env.set('ATTACHMENTS_DIR', app.makePath())
    const command = await ace.create(BackupRestore, [name, '--force'])

    await command.exec()

    command.assertFailed()
    command.assertLogMatches(/Refusing to restore attachments/)
    assert.isNotNull(await User.find(user.id))
  })
})
