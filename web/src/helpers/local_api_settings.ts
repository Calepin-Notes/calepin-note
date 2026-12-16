/**
 * Settings of the desktop app's local HTTP server (SPEC §8.10): off by
 * default, on a port the user may change. Kept on the device, per account.
 */

/** Port proposed until the user picks another one. */
export const defaultLocalApiPort = 46110

/** Ports the settings accept: the ones below 1024 need privileges. */
export const localApiPortRange = { min: 1024, max: 65535 } as const

export interface LocalApiSettings {
  enabled: boolean
  port: number
}

export const defaultLocalApiSettings: LocalApiSettings = { enabled: false, port: defaultLocalApiPort }

/** Name of the stored settings (`preferenceKey` adds the account). */
export const localApiSettingsName = 'desktop.localApi'

/** Whether `value` is a port the settings accept. */
export function isLocalApiPort(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= localApiPortRange.min &&
    value <= localApiPortRange.max
  )
}

/** The port typed in the settings, or `null` when it is not one. */
export function parseLocalApiPort(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d{1,5}$/.test(trimmed)) return null
  const port = Number(trimmed)
  return isLocalApiPort(port) ? port : null
}

/** The stored settings; anything else gives the defaults. */
export function parseLocalApiSettings(raw: string | null): LocalApiSettings {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (typeof value !== 'object' || value === null) return defaultLocalApiSettings
    const { enabled, port } = value as Record<string, unknown>
    return {
      enabled: enabled === true,
      port: isLocalApiPort(port) ? port : defaultLocalApiPort,
    }
  } catch {
    return defaultLocalApiSettings
  }
}

/** Address of the server, for the settings and the scripts. */
export function localApiAddress(port: number): string {
  return `http://127.0.0.1:${port}`
}

/** A first request a script can make: the latest notes, with the token. */
export function localApiExample(port: number, token: string): string {
  return `curl -H "Authorization: Bearer ${token}" ${localApiAddress(port)}/v1/notes`
}
