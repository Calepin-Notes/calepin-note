import vine from '@vinejs/vine'
import { parseIsoDateTime } from '#helpers/iso_date_time'

/**
 * A full ISO 8601 date-time with a zone (`Z` or an offset).
 */
const isoDateTimeRule = vine.createRule((value, _, field) => {
  if (typeof value !== 'string' || !parseIsoDateTime(value)) {
    field.report(
      'The {{ field }} field must be an ISO 8601 date-time in the years 0001 to 9999',
      'isoDateTime',
      field
    )
  }
})

/**
 * Schema of a client date-time, validated then turned into a Luxon DateTime.
 */
export function isoDateTime() {
  return vine
    .string()
    .use(isoDateTimeRule())
    .transform((value) => parseIsoDateTime(value)!)
}
