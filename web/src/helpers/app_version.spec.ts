import { expect, test } from 'vitest'
import { appVersion, parseAppVersion } from './app_version'

test('reads the version of a release build', () => {
  expect(parseAppVersion('0.4.0')).toBe('0.4.0')
})

test('has no version in any other build, this one included', () => {
  expect(parseAppVersion('')).toBeNull()
  expect(appVersion).toBeNull()
})
