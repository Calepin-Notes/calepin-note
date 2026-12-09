import type { TokenAbility } from '@calepin/shared'

/**
 * Ability of a token from its stored abilities. Anything but an explicit
 * `read_write` is read only: an unexpected value never grants writes.
 */
export function tokenAbility(abilities: readonly string[]): TokenAbility {
  return abilities.includes('read_write') ? 'read_write' : 'read'
}

/** Whether a token may call the write tools of the MCP server. */
export function canWrite(abilities: readonly string[]): boolean {
  return tokenAbility(abilities) === 'read_write'
}
