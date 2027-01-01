import vine from '@vinejs/vine'
import { billingIntervals } from '@calepin/shared'

/** `POST /api/billing/checkout`. */
export const billingCheckoutValidator = vine.create({
  interval: vine.enum(billingIntervals),
})
