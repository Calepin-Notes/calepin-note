import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type pg from 'pg'
import type { Serializable } from '@boringnode/bus/types/main'
import { NOTIFY_PAYLOAD_MAX_BYTES } from '#helpers/postgres_notify'
import { PostgresTransport, type TransportLogger } from '#transports/postgres_transport'

const channel = 'calepin::transport-test'

/** Keeps what the transport logs, to check it. */
class RecordingLogger implements TransportLogger {
  warnings: string[] = []
  errors: string[] = []

  warn(_details: Record<string, unknown>, message: string) {
    this.warnings.push(message)
  }

  error(_details: Record<string, unknown>, message: string) {
    this.errors.push(message)
  }
}

/**
 * A transport on the test database. `name` becomes its application_name, so
 * a test can find (and end) its connection.
 */
function transport(name: string, logger = new RecordingLogger()) {
  const connection = app.config.get<pg.ClientConfig>('database.connections.pg.connection')
  return new PostgresTransport({
    connection: { ...connection, application_name: name },
    reconnectDelay: { min: 20, max: 200 },
    logger: () => logger,
  }).setId(name) as PostgresTransport
}

/** Subscribes `receiver` to the test channel; the array fills as messages arrive. */
async function collect(receiver: PostgresTransport): Promise<Serializable[]> {
  const received: Serializable[] = []
  await receiver.subscribe(channel, (payload) => {
    received.push(payload)
  })
  return received
}

/** Opens the connection of a transport that only publishes. */
async function connect(subject: PostgresTransport): Promise<void> {
  await subject.subscribe('calepin::transport-unused', () => {})
}

async function eventually(check: () => boolean, timeoutMs = 2_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (!check()) {
    if (Date.now() > deadline) return false
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  return true
}

/** Long enough for a NOTIFY on the same machine to arrive, if it were coming. */
const quietPeriod = () => new Promise((resolve) => setTimeout(resolve, 300))

function waitForReconnect(subject: PostgresTransport): Promise<void> {
  return new Promise((resolve) => subject.onReconnect(resolve))
}

test.group('PostgresTransport', (group) => {
  const open: PostgresTransport[] = []
  const make = (name: string, logger?: RecordingLogger) => {
    const subject = transport(name, logger)
    open.push(subject)
    return subject
  }
  group.each.teardown(async () => {
    await Promise.all(open.splice(0).map((subject) => subject.disconnect()))
  })

  test('delivers a message published by another transport', async ({ assert }) => {
    const sender = make('transport-test-a')
    await connect(sender)
    const received = await collect(make('transport-test-b'))

    await sender.publish(channel, { channel: 'users/1', payload: { type: 'changed' } })

    assert.isTrue(await eventually(() => received.length === 1))
    assert.deepEqual(received, [{ channel: 'users/1', payload: { type: 'changed' } }])
  })

  test('ignores the messages it published itself', async ({ assert }) => {
    const subject = make('transport-test-self')
    const received = await collect(subject)

    await subject.publish(channel, 'mine')
    await quietPeriod()

    assert.deepEqual(received, [])
  })

  test('stops delivering once unsubscribed', async ({ assert }) => {
    const sender = make('transport-test-sender')
    await connect(sender)
    const receiver = make('transport-test-unsub')
    const received = await collect(receiver)

    await receiver.unsubscribe(channel)
    await sender.publish(channel, 'late')
    await quietPeriod()

    assert.deepEqual(received, [])
  })

  test('listens again after its connection is ended', async ({ assert }) => {
    const logger = new RecordingLogger()
    const sender = make('transport-test-sender2')
    await connect(sender)
    const receiver = make('transport-test-reconnect', logger)
    const received = await collect(receiver)
    const reconnected = waitForReconnect(receiver)

    await db.rawQuery(
      'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = ?',
      ['transport-test-reconnect']
    )
    await reconnected
    await sender.publish(channel, 'after reconnect')

    assert.isTrue(await eventually(() => received.length === 1))
    assert.deepEqual(received, ['after reconnect'])
    assert.include(logger.warnings, 'real-time transport lost its PostgreSQL connection')
  })

  test('rejects a publish while not connected, then connects', async ({ assert }) => {
    const subject = make('transport-test-lazy')
    const connected = waitForReconnect(subject)

    await assert.rejects(() => subject.publish(channel, 'early'), /not connected/)
    await connected
    await subject.publish(channel, 'now connected')
  })

  test('drops and logs a message too large for NOTIFY', async ({ assert }) => {
    const logger = new RecordingLogger()
    const sender = make('transport-test-large', logger)
    await connect(sender)
    const received = await collect(make('transport-test-large-rx'))

    await sender.publish(channel, 'x'.repeat(NOTIFY_PAYLOAD_MAX_BYTES))
    await quietPeriod()

    assert.deepEqual(received, [])
    assert.deepEqual(logger.errors, ['real-time message too large for PostgreSQL NOTIFY: dropped'])
  })

  test('refuses a channel name PostgreSQL would cut', async ({ assert }) => {
    const subject = make('transport-test-channel')

    await assert.rejects(() => subject.subscribe('c'.repeat(64), () => {}), /Channel name/)
  })

  test('disconnects while still connecting', async ({ assert }) => {
    const subject = transport('transport-test-early-close')
    const subscribed = subject.subscribe(channel, () => {})

    await subject.disconnect()

    await assert.rejects(() => subscribed, /disconnected/)
  })

  test('ignores a NOTIFY that is not a bus message', async ({ assert }) => {
    const receiver = make('transport-test-foreign')

    const received = await collect(receiver)

    await db.rawQuery('SELECT pg_notify(?, ?)', [channel, 'not json'])
    await quietPeriod()

    assert.deepEqual(received, [])
  })
})
