import type { BillingInterval } from '@calepin/shared'
import env from '#start/env'

/** What selling the paid plan through Stripe needs (`app/billing/README.md`). */
export interface BillingSettings {
  secretKey: string
  webhookSecret: string
  /** Price of the paid plan for each interval (`price_…`). */
  prices: Record<BillingInterval, string>
}

/**
 * The settings, or null when none is given: nothing is sold. Some without
 * the others stop the boot, rather than take payments that would never
 * reach the accounts.
 */
export function resolveBillingSettings(
  values: Record<
    'STRIPE_SECRET_KEY' | 'STRIPE_WEBHOOK_SECRET' | 'STRIPE_PRICE_MONTHLY' | 'STRIPE_PRICE_YEARLY',
    string | undefined
  >
): BillingSettings | null {
  const missing = Object.entries(values).flatMap(([name, value]) => (value ? [] : [name]))
  if (missing.length === Object.keys(values).length) return null
  if (missing.length > 0) {
    throw new Error(`Payments need every Stripe variable; missing: ${missing.join(', ')}`)
  }
  return {
    secretKey: values.STRIPE_SECRET_KEY!,
    webhookSecret: values.STRIPE_WEBHOOK_SECRET!,
    prices: { month: values.STRIPE_PRICE_MONTHLY!, year: values.STRIPE_PRICE_YEARLY! },
  }
}

const billingConfig = resolveBillingSettings({
  STRIPE_SECRET_KEY: env.get('STRIPE_SECRET_KEY'),
  STRIPE_WEBHOOK_SECRET: env.get('STRIPE_WEBHOOK_SECRET'),
  STRIPE_PRICE_MONTHLY: env.get('STRIPE_PRICE_MONTHLY'),
  STRIPE_PRICE_YEARLY: env.get('STRIPE_PRICE_YEARLY'),
})

export default billingConfig
