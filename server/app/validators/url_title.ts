import vine from '@vinejs/vine'
import { maxUrlTitleUrlLength } from '@calepin/shared'
import { isHttpUrl } from '#helpers/outbound_url'

const httpUrlRule = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string' || !isHttpUrl(value)) {
    field.report('The {{ field }} field must be an http or https URL', 'httpUrl', field)
  }
})

export const lookupUrlTitleValidator = vine.create({
  url: vine.string().trim().maxLength(maxUrlTitleUrlLength).use(httpUrlRule()),
})
