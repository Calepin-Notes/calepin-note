import vine from '@vinejs/vine'
import { isTimeZone, maxTimeZoneLength, themeFamilies } from '@calepin/shared'

const timeZoneRule = vine.createRule((value, _options, field) => {
  if (!isTimeZone(value)) {
    field.report('The {{ field }} field must be a valid IANA time zone', 'timeZone', field)
  }
})

/**
 * Every field is optional and only the ones given change; `themeStepSeen`
 * can only be set (the step is shown once per account).
 */
export const updateAccountValidator = vine.create({
  timeZone: vine.string().trim().maxLength(maxTimeZoneLength).use(timeZoneRule()).optional(),
  theme: vine.enum(themeFamilies).optional(),
  themeStepSeen: vine.literal(true).optional(),
})
