import type { Serializable } from '@boringnode/bus/types/main'

/**
 * PostgreSQL rejects a NOTIFY payload of 8000 bytes or more.
 * https://www.postgresql.org/docs/current/sql-notify.html
 */
export const NOTIFY_PAYLOAD_MAX_BYTES = 7999

/** Longer channel names are cut by LISTEN and refused by pg_notify (NAMEDATALEN - 1). */
export const CHANNEL_NAME_MAX_BYTES = 63

/** A message of the bus as it travels in a NOTIFY payload. */
export interface NotifyMessage {
  busId: string
  payload: Serializable
}

export interface DelayRange {
  min: number
  max: number
}

export function isValidChannelName(channel: string): boolean {
  const bytes = Buffer.byteLength(channel)
  return bytes > 0 && bytes <= CHANNEL_NAME_MAX_BYTES
}

export function encodeNotifyMessage(message: NotifyMessage): string {
  return JSON.stringify(message)
}

export function fitsNotifyPayload(encoded: string): boolean {
  return Buffer.byteLength(encoded) <= NOTIFY_PAYLOAD_MAX_BYTES
}

/** The bus message in a payload, or null when it is not one (someone else's NOTIFY). */
export function decodeNotifyMessage(payload: string): NotifyMessage | null {
  let value: unknown
  try {
    value = JSON.parse(payload)
  } catch {
    return null
  }
  const isMessage =
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'busId') === 'string' &&
    Object.hasOwn(value, 'payload')
  return isMessage ? (value as NotifyMessage) : null
}

/** Wait before connection attempt `attempt` (from 0): doubles from `min`, capped at `max`. */
export function reconnectDelay(attempt: number, range: DelayRange): number {
  return Math.min(range.max, range.min * 2 ** attempt)
}
