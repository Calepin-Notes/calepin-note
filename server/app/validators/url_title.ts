import vine from '@vinejs/vine'
import { maxUrlTitleUrlLength } from '@calepin/shared'
import { isHttpUrl } from '#helpers/outbound_url'

/**
 * An absolute `http:` or `https:` URL. The message shown to the user is
 * `validator.shared.messages.httpUrl` of `resources/lang/{fr,en}`, picked
 * by the rule name; the text below is only the fallback of a missing key.
 */
const httpUrlRule = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string' || !isHttpUrl(value)) {
    field.report('The {{ field }} field must be an http or https URL', 'httpUrl', field)
  }
})

export const lookupUrlTitleValidator = vine.create({
  url: vine.string().trim().maxLength(maxUrlTitleUrlLength).use(httpUrlRule()),
})
