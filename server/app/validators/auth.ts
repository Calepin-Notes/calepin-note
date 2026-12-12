import vine from '@vinejs/vine'
import { locales } from '@calepin/shared'
import {
  emailField as email,
  newPasswordField as password,
  passwordToCheckField,
} from '#validators/rules/credentials'
const token = () => vine.string().trim().minLength(20).maxLength(200)

export const registerValidator = vine.create({
  email: email(),
  password: password(),
  locale: vine.enum(locales).optional(),
})

export const loginValidator = vine.create({
  email: email(),
  password: passwordToCheckField(),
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
