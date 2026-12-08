import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { parseIsoDateTime, toIsoDateTime, toIsoDateTimeOrNull } from '#helpers/iso_date_time'

test.group('helpers / iso_date_time', () => {
  test('parses an ISO 8601 date-time with a zone', ({ assert }) => {
    assert.equal(
      parseIsoDateTime('2026-01-02T03:04:05.678Z')?.toMillis(),
      Date.UTC(2026, 0, 2, 3, 4, 5, 678)
    )
    assert.equal(
      parseIsoDateTime('2026-01-02T04:04:05+01:00')?.toMillis(),
      Date.UTC(2026, 0, 2, 3, 4, 5)
    )
  })

  test('refuses dates without a zone, partial or impossible dates and free text', ({ assert }) => {
    assert.isNull(parseIsoDateTime('2026-01-02T03:04:05'))
    assert.isNull(parseIsoDateTime('2026-01-02'))
    assert.isNull(parseIsoDateTime('2026-13-45T03:04:05Z'))
    assert.isNull(parseIsoDateTime('yesterday'))
  })

  test('accepts the years 0001 to 9999 in UTC only', ({ assert }) => {
    assert.isNotNull(parseIsoDateTime('0001-01-01T00:00:00.000Z'))
    assert.isNotNull(parseIsoDateTime('9999-12-31T23:59:59.999Z'))
    assert.isNull(parseIsoDateTime('0000-06-01T00:00:00Z'))
    // Year 1 locally, year 0 once converted to UTC.
    assert.isNull(parseIsoDateTime('0001-01-01T00:30:00+01:00'))
    // Year 9999 locally, year 10000 in UTC.
    assert.isNull(parseIsoDateTime('9999-12-31T23:30:00-01:00'))
  })

  test('formats in UTC with milliseconds', ({ assert }) => {
    const value = DateTime.fromISO('2026-01-02T04:04:05.5+01:00', { setZone: true })

    assert.equal(toIsoDateTime(value), '2026-01-02T03:04:05.500Z')
    assert.isNull(toIsoDateTimeOrNull(null))
    assert.equal(toIsoDateTimeOrNull(value), '2026-01-02T03:04:05.500Z')
  })
})
