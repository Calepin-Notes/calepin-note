import vine from '@vinejs/vine'

/**
 * Refuses the field when the sibling field `other` is given too: one of
 * the two, never both.
 */
const notWithRule = vine.createRule<{ other: string }>((_value, options, field) => {
  if (vine.helpers.isObject(field.parent) && field.parent[options.other] !== undefined) {
    field.report(
      `The {{ field }} field cannot be sent together with ${options.other}`,
      'notWith',
      field,
      { other: options.other }
    )
  }
})

export function notWith(other: string) {
  return notWithRule({ other })
}
