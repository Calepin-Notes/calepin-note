import vine from '@vinejs/vine'
import {
  isAppVersion,
  isTimeZone,
  locales,
  maxTimeZoneLength,
  themeFamilies,
} from '@calepin/shared'
import { emailField, newPasswordField, passwordToCheckField } from '#validators/rules/credentials'

const timeZoneRule = vine.createRule((value, _options, field) => {
  if (!isTimeZone(value)) {
    field.report('The {{ field }} field must be a valid IANA time zone', 'timeZone', field)
  }
})

const appVersionRule = vine.createRule((value, _options, field) => {
  if (!isAppVersion(value)) {
    field.report('The {{ field }} field must be a version like 1.2.3', 'appVersion', field)
  }
})

/**
 * Every field is optional and only the ones given change; `themeStepSeen`
 * and `onboardingCompleted` can only be set (the step is shown once per
 * account, the assistant opens by itself once per account). A new e-mail
 * address or password needs the current password.
 */
export const updateAccountValidator = vine.create({
  timeZone: vine.string().trim().maxLength(maxTimeZoneLength).use(timeZoneRule()).optional(),
  theme: vine.enum(themeFamilies).optional(),
  locale: vine.enum(locales).optional(),
  email: emailField().optional(),
  password: newPasswordField().optional(),
  currentPassword: passwordToCheckField().optional().requiredIfAnyExists(['email', 'password']),
  themeStepSeen: vine.literal(true).optional(),
  onboardingCompleted: vine.literal(true).optional(),
  lastSeenVersion: vine.string().use(appVersionRule()).optional(),
  mcpEnabled: vine.boolean({ strict: true }).optional(),
})

/** `POST /api/account/email/confirm`: the token of the link sent to the new address. */
export const confirmEmailChangeValidator = vine.create({
  token: vine.string().trim().minLength(20).maxLength(200),
})
