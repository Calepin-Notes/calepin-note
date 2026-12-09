import { expect, onTestFinished, test, vi } from 'vitest'
import { syncTimings } from '@/helpers/sync_timing'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, sampleNote } from '@/test/sync_client'

test('a write made during a cycle is pushed shortly after, not at the periodic delay', async () => {
  const server = new FakeSyncServer()
  const device = await createTestClient(server, 'device-a')
  onTestFinished(() => device.close())
  let release = () => {}
  device.transport.gate = new Promise((resolve) => (release = resolve))
  device.engine.start()
  await vi.waitFor(() => expect(device.statuses.at(-1)).toMatchObject({ syncing: true }))
  const { notebook, note } = sampleNote('n1', { title: 'Written mid-cycle' })

  await device.write([
    { entity: 'notebooks', record: notebook },
    { entity: 'notes', record: note },
  ])
  release()

  await vi.waitFor(() => expect(server.row('notes', 'n1')).toBeDefined(), {
    timeout: syncTimings.afterWriteMs + 1_500,
  })
})
