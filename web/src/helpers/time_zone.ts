import { isTimeZone } from '@calepin/shared'

/**
 * IANA time zone of this device, `null` when the runtime does not give a
 * known one.
 */
export function deviceTimeZone(): string | null {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone
  return isTimeZone(zone) ? zone : null
}

/**
 * The time zone to record on the account (used by the MCP server for
 * template dates), or `null` when the account already has it.
 */
export function timeZoneToRecord(accountZone: string, deviceZone: string | null): string | null {
  return deviceZone !== null && deviceZone !== accountZone ? deviceZone : null
}
