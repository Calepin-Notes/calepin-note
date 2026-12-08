import vine from '@vinejs/vine'
import { locales, passwordRules } from '@calepin/shared'

const email = () => vine.string().trim().email().maxLength(254)
const password = () =>
  vine.string().minLength(passwordRules.minLength).maxLength(passwordRules.maxLength)
const token = () => vine.string().trim().minLength(20).maxLength(200)

export const registerValidator = vine.create({
  email: email(),
  password: password(),
  locale: vine.enum(locales).optional(),
})

export const loginValidator = vine.create({
  email: email(),
  password: vine.string().maxLength(passwordRules.maxLength),
})

export const verifyEmailValidator = vine.create({
  token: token(),
})

export const forgotPasswordValidator = vine.create({
  email: email(),
})

export const resetPasswordValidator = vine.create({
  token: token(),
  password: password(),
})
