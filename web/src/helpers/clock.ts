import { v7 as uuidv7 } from 'uuid'

/**
 * Current time as an ISO 8601 string (the wire format of every timestamp).
 */
export function nowIso(): string {
  return new Date().toISOString()
}

/**
 * Client-generated identifier of every synced entity and mutation (SPEC §5).
 */
export function newId(): string {
  return uuidv7()
}
