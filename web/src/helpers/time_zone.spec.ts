import { expect, test } from 'vitest'
import { isTimeZone } from '@calepin/shared'
import { deviceTimeZone, timeZoneToRecord } from './time_zone'

test('reads a valid time zone of the device', () => {
  const zone = deviceTimeZone()

  expect(zone === null || isTimeZone(zone)).toBe(true)
})

test('records the device time zone when the account has another one', () => {
  expect(timeZoneToRecord('UTC', 'Europe/Paris')).toBe('Europe/Paris')
})

test('records nothing when the zones match or the device has none', () => {
  expect(timeZoneToRecord('Europe/Paris', 'Europe/Paris')).toBeNull()
  expect(timeZoneToRecord('UTC', null)).toBeNull()
})
