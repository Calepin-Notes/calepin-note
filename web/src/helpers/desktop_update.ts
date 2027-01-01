import { isAppVersion } from '@calepin/shared'
import type { NativeListen } from './desktop_tray'

/**
 * Desktop app installed from the `.deb` (SPEC §8.10, issue #284): it cannot
 * update itself without a password. The native side
 * (desktop/src-tauri/src/updates.rs) reads the update feed, keeps the newer
 * version it found and emits this event; the SPA then asks which one it is.
 * Every other installation updates itself and is never told anything.
 */
export const PACKAGE_EVENT = 'updates:package-available'

/** Command that gives the newer version, or `null`. */
export const AVAILABLE_PACKAGE_COMMAND = 'available_package'

/** What the notice needs of the native side. */
export interface UpdateNative {
  listen: NativeListen
  available: () => Promise<unknown>
}

/** The newer version, or `null` for none, a failure or anything that is no version. */
export async function readAvailablePackage(available: UpdateNative['available']): Promise<string | null> {
  const version = await available().catch(() => null)
  return typeof version === 'string' && isAppVersion(version) ? version : null
}

/** The version whose notice was closed on this device, as kept in `localStorage`. */
export function parseDismissedVersion(raw: string | null): string | null {
  try {
    const version: unknown = JSON.parse(raw ?? 'null')
    return typeof version === 'string' && isAppVersion(version) ? version : null
  } catch {
    return null
  }
}

/** The `.deb` of the latest release, under its fixed name (see `brand.desktopDownloads`). */
export function debDownloadUrl(brand: { downloadsRepository: string; desktopDownloads: { deb: string } }): string {
  return `https://github.com/${brand.downloadsRepository}/releases/latest/download/${brand.desktopDownloads.deb}`
}
