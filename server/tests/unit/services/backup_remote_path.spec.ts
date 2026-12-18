import { test } from '@japa/runner'
import { remotePath } from '#services/backup_service'

test.group('remotePath', () => {
  test('puts a backup under the path of the remote', ({ assert }) => {
    assert.equal(
      remotePath('bucket:calepin', '2026-12-18T013000Z'),
      'bucket:calepin/2026-12-18T013000Z'
    )
  })

  test('puts a backup at the root of a remote named alone', ({ assert }) => {
    assert.equal(remotePath('offsite:', '2026-12-18T013000Z'), 'offsite:2026-12-18T013000Z')
  })
})
