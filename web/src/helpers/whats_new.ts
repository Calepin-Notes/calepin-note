import { compareAppVersions, type AuthUser } from '@calepin/shared'
import type { WhatsNewRelease } from '@/whats_new/releases'

/**
 * The releases a build may show, newest first: those up to its own
 * version. An entry is written before its release, so a fix released
 * meanwhile must not show it. A build without a version shows them all.
 */
export function releasesUpTo(
  releases: readonly WhatsNewRelease[],
  running: string | null
): WhatsNewRelease[] {
  return releases
    .filter(({ version }) => running === null || compareAppVersions(version, running) <= 0)
    .sort((left, right) => compareAppVersions(right.version, left.version))
}

/** The newest release the account has not seen, `null` when there is none to announce. */
export function releaseToAnnounce(
  releases: readonly WhatsNewRelease[],
  running: string | null,
  lastSeen: string | null
): WhatsNewRelease | null {
  if (running === null) return null
  const latest = releasesUpTo(releases, running)[0]
  if (!latest) return null
  return lastSeen === null || compareAppVersions(latest.version, lastSeen) > 0 ? latest : null
}

/**
 * Whether the account starts here: no version recorded, and the
 * first-launch assistant neither finished nor skipped. It starts from the
 * running version, without the news of the past ones. An account that is
 * past the assistant is older than this record: it was updated.
 */
export function startsWithThisVersion(
  user: Pick<AuthUser, 'lastSeenVersion' | 'onboardingCompleted'>
): boolean {
  return !user.lastSeenVersion && user.onboardingCompleted === false
}
