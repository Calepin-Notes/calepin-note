import vine from '@vinejs/vine'
import { isTimeZone, maxTimeZoneLength } from '@calepin/shared'

const timeZoneRule = vine.createRule((value, _options, field) => {
  if (!isTimeZone(value)) {
    field.report('The {{ field }} field must be a valid IANA time zone', 'timeZone', field)
  }
})

export const updateAccountValidator = vine.create({
  timeZone: vine.string().trim().maxLength(maxTimeZoneLength).use(timeZoneRule()),
})
