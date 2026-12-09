import { pastelTokens, type PastelToken } from '../brand.js'

/**
 * Stable pastel for an entity id: the same id always gets the same
 * pastel, on every device and on the server (tags created by an agent).
 */
export function pastelForId(id: string): PastelToken {
  const hash = [...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)
  return pastelTokens[hash % pastelTokens.length] ?? 'mint'
}
