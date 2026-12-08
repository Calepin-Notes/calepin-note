import { createHash } from 'node:crypto'
import type { SyncMutation } from '@calepin/shared'

/**
 * JSON text of a value with the keys of every object sorted, so that two
 * payloads holding the same data always give the same text. Array order is
 * kept; `undefined` members are dropped, as `JSON.stringify` does.
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item ?? null)).join(',')}]`
  }
  if (typeof value === 'object' && value !== null) {
    const members = Object.entries(value)
      .filter(([, member]) => member !== undefined)
      .sort(([a], [b]) => compareCodeUnits(a, b))
      .map(([key, member]) => `${JSON.stringify(key)}:${canonicalJson(member)}`)
    return `{${members.join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * Plain code-unit order, independent of the server locale.
 */
function compareCodeUnits(a: string, b: string): number {
  if (a < b) {
    return -1
  }
  return a > b ? 1 : 0
}

/**
 * Digest of what a mutation asks for (sha256 hex of
 * `entity|id|op|base_revision|canonical data`), stored with its result: a
 * replayed `mutation_id` must carry the very same mutation to get the
 * stored answer back.
 */
export function mutationFingerprint(
  mutation: Pick<SyncMutation, 'entity' | 'id' | 'op' | 'base_revision' | 'data'>
): string {
  const parts = [
    mutation.entity,
    mutation.id,
    mutation.op,
    String(mutation.base_revision),
    canonicalJson(mutation.data),
  ]
  return createHash('sha256').update(parts.join('|')).digest('hex')
}
