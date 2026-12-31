import { expect, test } from 'vitest'
import { debDownloadUrl, parseDismissedVersion, readAvailablePackage } from './desktop_update'

test('reads the newer version the native side found', async () => {
  expect(await readAvailablePackage(async () => '1.2.0')).toBe('1.2.0')
})

test('reads nothing when there is none, or when the native side fails', async () => {
  expect(await readAvailablePackage(async () => null)).toBeNull()
  expect(await readAvailablePackage(() => Promise.reject(new Error('refused')))).toBeNull()
})

test('ignores an answer that is no version', async () => {
  expect(await readAvailablePackage(async () => 'soon')).toBeNull()
  expect(await readAvailablePackage(async () => ({ version: '1.2.0' }))).toBeNull()
})

test('reads the dismissed version, whatever was stored', () => {
  expect(parseDismissedVersion('"1.2.0"')).toBe('1.2.0')
  for (const raw of [null, 'null', '1.2.0', '{', '"x"', '[]']) expect(parseDismissedVersion(raw)).toBeNull()
})

test('links to the package of the latest release', () => {
  expect(debDownloadUrl({ downloadsRepository: 'owner/app', desktopDownloads: { deb: 'App.deb' } })).toBe(
    'https://github.com/owner/app/releases/latest/download/App.deb'
  )
})
