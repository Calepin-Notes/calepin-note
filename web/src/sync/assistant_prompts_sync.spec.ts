import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildAssistantPrompt, touch } from '@/helpers/entities'
import { FakeSyncServer } from '@/test/fake_sync_server'
import { createTestClient, testNow, type TestClient } from '@/test/sync_client'

/** Sync of the user's prompts for the AI assistant (issue #134). */
let server: FakeSyncServer
let clients: TestClient[]

beforeEach(() => {
  server = new FakeSyncServer()
  clients = []
})
afterEach(async () => {
  await Promise.all(clients.map((client) => client.close()))
})

async function client(name: string): Promise<TestClient> {
  const created = await createTestClient(server, name)
  clients.push(created)
  return created
}

const prompt = (id: string, name = 'Translate', instruction = 'Into English.') =>
  buildAssistantPrompt({ userId: 'u', id, now: testNow }, { name, instruction })

const write = (target: TestClient, record: ReturnType<typeof prompt>) =>
  target.write([{ entity: 'assistant_prompts', record }])

const live = async (target: TestClient) =>
  (await target.db.assistant_prompts.toArray()).filter((row) => row.deleted_at === null)

test('a prompt written offline reaches the other devices once back online', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  await write(a, prompt('p1'))
  a.transport.faults.push('before')
  await a.engine.runCycle()
  expect(server.all('assistant_prompts')).toEqual([])

  await a.engine.runCycle()
  await b.engine.runCycle()

  expect(await live(b)).toMatchObject([{ id: 'p1', name: 'Translate', instruction: 'Into English.' }])
  expect(await a.db.outbox.count()).toBe(0)
})

test('an edit and a deletion follow on the other devices', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  await write(a, prompt('p1'))
  await write(a, prompt('p2', 'Shorten', 'Make it short.'))
  await a.engine.runCycle()
  await b.engine.runCycle()

  const [first, second] = await live(b)
  if (!first || !second) throw new Error('Both prompts should be pulled')
  await write(b, touch(first, { name: 'To English' }, '2026-12-08T11:00:00.000Z'))
  await write(b, touch(second, { deleted_at: '2026-12-08T11:00:00.000Z' }, '2026-12-08T11:00:00.000Z'))
  await b.engine.runCycle()
  await a.engine.runCycle()

  expect(await live(a)).toMatchObject([{ id: 'p1', name: 'To English' }])
})

test('a push whose answer was lost is replayed without a second prompt', async () => {
  const a = await client('device-a')
  await write(a, prompt('p1'))
  a.transport.faults.push('after')

  await a.engine.runCycle()
  await a.engine.runCycle()

  expect(server.all('assistant_prompts')).toHaveLength(1)
  expect(await live(a)).toHaveLength(1)
})

test('the same prompt added on two devices ends up once everywhere', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  await write(a, prompt('p2'))
  await write(b, prompt('p1'))
  await write(b, prompt('p3', 'Only on B', 'x'))

  for (const device of [a, b, b, a, b, a]) await device.engine.runCycle()

  expect((await live(a)).map((row) => row.id)).toEqual(['p1', 'p3'])
  expect((await live(b)).map((row) => row.id)).toEqual(['p1', 'p3'])
  expect(server.all('assistant_prompts').filter((row) => row.deleted_at === null)).toHaveLength(2)
})

test('a device that pulled before prompts were synced receives the older ones', async () => {
  const [a, b] = [await client('device-a'), await client('device-b')]
  await write(a, prompt('p1'))
  await a.engine.runCycle()
  await b.db.sync_state.bulkPut([
    { key: 'last_seq', value: 12 },
    { key: 'attachments_backfilled', value: true },
    { key: 'shares_backfilled', value: true },
  ])

  await b.engine.runCycle()

  expect(await live(b)).toHaveLength(1)
  expect((await b.db.sync_state.get('assistant_prompts_backfilled'))?.value).toBe(true)
})
