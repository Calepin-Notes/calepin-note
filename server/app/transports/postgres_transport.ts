import pg from 'pg'
import type {
  Serializable,
  SubscribeHandler,
  Transport,
  TransportFactory,
} from '@boringnode/bus/types/main'
import {
  CHANNEL_NAME_MAX_BYTES,
  NOTIFY_PAYLOAD_MAX_BYTES,
  decodeNotifyMessage,
  encodeNotifyMessage,
  fitsNotifyPayload,
  isValidChannelName,
  reconnectDelay,
  type DelayRange,
} from '#helpers/postgres_notify'

const defaultDelays: DelayRange = { min: 200, max: 10_000 }

/** Where the transport reports a lost connection or a dropped message. */
export interface TransportLogger {
  warn(details: Record<string, unknown>, message: string): void
  error(details: Record<string, unknown>, message: string): void
}

export interface PostgresTransportConfig {
  /** A connection of its own, held open for LISTEN (never taken from Lucid's pool). */
  connection: pg.ClientConfig
  /** Waits between two connection attempts, doubling from `min` up to `max` (ms). */
  reconnectDelay?: DelayRange
  /** Resolved at each use: the app's logger only exists once it has booted. */
  logger?: () => TransportLogger | undefined
}

/**
 * Transport of @boringnode/bus over PostgreSQL LISTEN/NOTIFY (issue #225), so
 * that Transmit relays its broadcasts and subscriptions between several
 * server instances without another service than the app's database.
 *
 * One dedicated connection per transport both listens and notifies. When it
 * drops, the transport reconnects with a growing delay, listens again to
 * every channel, then calls the `onReconnect` callbacks: the bus publishes
 * then the messages it kept while publishing failed. A subscription made
 * while the database is unreachable waits for the connection.
 */
export class PostgresTransport implements Transport {
  readonly #config: PostgresTransportConfig
  readonly #handlers = new Map<string, SubscribeHandler<any>[]>()
  readonly #reconnectCallbacks: Array<() => void> = []
  #id: string | undefined
  #client: pg.Client | null = null
  #connecting: Promise<pg.Client> | null = null
  #retryTimer: NodeJS.Timeout | null = null
  #attempt = 0
  #closed = false

  constructor(config: PostgresTransportConfig) {
    this.#config = config
  }

  setId(id: string): Transport {
    this.#id = id
    return this
  }

  onReconnect(callback: () => void): void {
    this.#reconnectCallbacks.push(callback)
  }

  /**
   * Rejects while the connection is down: the bus keeps the message and
   * publishes it again on reconnection. A payload too large for NOTIFY is
   * dropped and logged instead, since no retry could ever send it.
   */
  async publish(channel: string, message: Serializable): Promise<void> {
    if (this.#id === undefined) throw new Error('Set the bus id before publishing')
    assertChannelName(channel)
    const encoded = encodeNotifyMessage({ busId: this.#id, payload: message })
    if (!fitsNotifyPayload(encoded)) {
      this.#logger()?.error(
        { channel, bytes: Buffer.byteLength(encoded), limit: NOTIFY_PAYLOAD_MAX_BYTES },
        'real-time message too large for PostgreSQL NOTIFY: dropped'
      )
      return
    }
    const client = this.#client
    if (!client) {
      this.#connect()
      throw new Error('PostgreSQL transport is not connected')
    }
    await client.query('SELECT pg_notify($1, $2)', [channel, encoded])
  }

  async subscribe<T extends Serializable>(channel: string, handler: SubscribeHandler<T>) {
    assertChannelName(channel)
    const handlers = this.#handlers.get(channel) ?? []
    handlers.push(handler)
    this.#handlers.set(channel, handlers)
    if (handlers.length > 1) return

    const client = await this.#connected()
    // A new connection listens to every channel already, this one included.
    if (client === this.#client) {
      try {
        await client.query(`LISTEN ${client.escapeIdentifier(channel)}`)
      } catch (error) {
        // A connection lost meanwhile listens again once back; anything else fails.
        if (client === this.#client) throw error
      }
    }
  }

  async unsubscribe(channel: string): Promise<void> {
    this.#handlers.delete(channel)
    const client = this.#client
    if (client) await client.query(`UNLISTEN ${client.escapeIdentifier(channel)}`)
  }

  async disconnect(): Promise<void> {
    this.#closed = true
    if (this.#retryTimer) clearTimeout(this.#retryTimer)
    this.#retryTimer = null
    const client = this.#client
    this.#client = null
    await this.#connecting?.catch(() => undefined)
    if (client) await endQuietly(client)
  }

  #logger(): TransportLogger | undefined {
    return this.#config.logger?.()
  }

  /** The open connection, once there is one; rejects only after `disconnect()`. */
  #connected(): Promise<pg.Client> {
    if (this.#client) return Promise.resolve(this.#client)
    return this.#connect()
  }

  #connect(): Promise<pg.Client> {
    if (this.#closed) return Promise.reject(new Error('PostgreSQL transport is disconnected'))
    this.#connecting ??= this.#connectUntilOpen().finally(() => {
      this.#connecting = null
    })
    return this.#connecting
  }

  async #connectUntilOpen(): Promise<pg.Client> {
    while (true) {
      if (this.#closed) throw new Error('PostgreSQL transport is disconnected')
      try {
        return await this.#open()
      } catch (error) {
        if (this.#closed) throw error
        const delay = this.#nextDelay()
        this.#logger()?.warn(
          { err: error, retryInMs: delay },
          'real-time transport cannot reach PostgreSQL'
        )
        await new Promise<void>((resolve) => {
          this.#retryTimer = setTimeout(resolve, delay)
        })
        this.#retryTimer = null
      }
    }
  }

  async #open(): Promise<pg.Client> {
    const client = new pg.Client({ keepAlive: true, ...this.#config.connection })
    // Before connect(): an error with no listener would crash the process.
    client.on('error', (error) => this.#onConnectionLost(client, error))
    client.on('end', () => this.#onConnectionLost(client))
    client.on('notification', (notification) =>
      this.#onNotification(notification.channel, notification.payload)
    )
    try {
      await client.connect()
      for (const channel of this.#handlers.keys()) {
        await client.query(`LISTEN ${client.escapeIdentifier(channel)}`)
      }
    } catch (error) {
      await endQuietly(client)
      throw error
    }
    if (this.#closed) {
      await endQuietly(client)
      throw new Error('PostgreSQL transport is disconnected')
    }
    this.#client = client
    this.#attempt = 0
    for (const callback of this.#reconnectCallbacks) callback()
    return client
  }

  #nextDelay(): number {
    const delay = reconnectDelay(this.#attempt, this.#config.reconnectDelay ?? defaultDelays)
    this.#attempt += 1
    return delay
  }

  #onConnectionLost(client: pg.Client, error?: Error): void {
    if (client !== this.#client) return
    this.#client = null
    void endQuietly(client)
    if (this.#closed) return
    this.#logger()?.warn({ err: error }, 'real-time transport lost its PostgreSQL connection')
    this.#connect().catch(() => undefined)
  }

  #onNotification(channel: string, payload: string | undefined): void {
    const handlers = this.#handlers.get(channel)
    if (!handlers || payload === undefined) return
    const message = decodeNotifyMessage(payload)
    // An instance hears its own NOTIFY: Transmit has already delivered it locally.
    if (!message || message.busId === this.#id) return
    for (const handler of handlers) void handler(message.payload)
  }
}

/** Factory for the `transport.driver` option of config/transmit.ts. */
export function postgres(config: PostgresTransportConfig): TransportFactory {
  return () => new PostgresTransport(config)
}

function assertChannelName(channel: string): void {
  if (!isValidChannelName(channel)) {
    throw new Error(`Channel name must be 1 to ${CHANNEL_NAME_MAX_BYTES} bytes: "${channel}"`)
  }
}

async function endQuietly(client: pg.Client): Promise<void> {
  try {
    await client.end()
  } catch {
    // Already closed.
  }
}
