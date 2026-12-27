import { isAppVersion } from '@calepin/shared'

export function parseAppVersion(built: string): string | null {
  return isAppVersion(built) ? built : null
}

/**
 * Version this build was made with (`APP_VERSION`, set by the release
 * workflow for the web image and the desktop app). `null` for any other
 * build: it is no release, so it has nothing new to announce.
 */
export const appVersion: string | null = parseAppVersion(__APP_VERSION__)
