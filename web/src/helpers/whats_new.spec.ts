import { expect, test } from 'vitest'
import type { WhatsNewRelease } from '@/whats_new/releases'
import { releaseToAnnounce, releasesUpTo, startsWithThisVersion } from './whats_new'

function release(version: string): WhatsNewRelease {
  return { version, date: '2026-12-28', items: { en: ['One'], fr: ['Un'] } }
}
const releases = [release('0.9.0'), release('0.10.0'), release('0.4.0')]
const versions = (list: WhatsNewRelease[]) => list.map(({ version }) => version)

test('lists the releases newest first, up to the running version', () => {
  expect(versions(releasesUpTo(releases, '0.10.0'))).toEqual(['0.10.0', '0.9.0', '0.4.0'])
  expect(versions(releasesUpTo(releases, '0.9.3'))).toEqual(['0.9.0', '0.4.0'])
  expect(releasesUpTo(releases, '0.3.0')).toEqual([])
})

test('lists every release in a build without a version', () => {
  expect(versions(releasesUpTo(releases, null))).toEqual(['0.10.0', '0.9.0', '0.4.0'])
})

test('announces the newest release the account has not seen', () => {
  expect(releaseToAnnounce(releases, '0.10.0', '0.4.0')?.version).toBe('0.10.0')
  expect(releaseToAnnounce(releases, '0.9.0', '0.4.0')?.version).toBe('0.9.0')
})

test('announces the running release to an account that recorded none', () => {
  expect(releaseToAnnounce(releases, '0.10.0', null)?.version).toBe('0.10.0')
})

test.each([
  ['a release already seen', '0.10.0', '0.10.0'],
  ['a fix without news', '0.10.1', '0.10.0'],
  ['a device older than the last version seen', '0.9.0', '0.10.0'],
  ['a build without a version', null, '0.4.0'],
  ['a version older than every entry', '0.3.0', null],
])('announces nothing for %s', (_case, running, lastSeen) => {
  expect(releaseToAnnounce(releases, running, lastSeen)).toBeNull()
})

test('an account starts here until it has a version or is past the assistant', () => {
  expect(startsWithThisVersion({ lastSeenVersion: null, onboardingCompleted: false })).toBe(true)
  expect(startsWithThisVersion({ lastSeenVersion: null, onboardingCompleted: true })).toBe(false)
  expect(startsWithThisVersion({ lastSeenVersion: '0.4.0', onboardingCompleted: false })).toBe(false)
})
