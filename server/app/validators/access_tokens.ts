import vine from '@vinejs/vine'
import { maxTokenNameLength, tokenAbilities } from '@calepin/shared'

export const createAccessTokenValidator = vine.create({
  name: vine.string().trim().minLength(1).maxLength(maxTokenNameLength),
  ability: vine.enum(tokenAbilities),
})
