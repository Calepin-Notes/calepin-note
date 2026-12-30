import vine from '@vinejs/vine'
import {
  assistantBaseUrlMaxLength,
  assistantModelMaxLength,
  assistantProviders,
  isAppVersion,
  isTimeZone,
  locales,
  maxTimeZoneLength,
  themeFamilies,
  type AssistantProvider,
} from '@calepin/shared'
import { nulFreeString } from '#validators/rules/nul_free'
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

const assistantModel = () => nulFreeString().maxLength(assistantModelMaxLength).optional()

/**
 * What the account keeps of the AI assistant (SPEC §9). The fields are
 * named one by one and anything else is dropped: a key sent by mistake
 * never reaches the database.
 */
const assistantSettingsSchema = vine.object({
  provider: vine.enum(assistantProviders).optional(),
  models: vine
    .object(
      Object.fromEntries(
        assistantProviders.map((provider) => [provider, assistantModel()])
      ) as Record<AssistantProvider, ReturnType<typeof assistantModel>>
    )
    .optional(),
  customBaseUrl: nulFreeString().maxLength(assistantBaseUrlMaxLength).optional(),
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
  assistantSettings: assistantSettingsSchema.optional(),
})

/** `POST /api/account/email/confirm`: the token of the link sent to the new address. */
export const confirmEmailChangeValidator = vine.create({
  token: vine.string().trim().minLength(20).maxLength(200),
})
