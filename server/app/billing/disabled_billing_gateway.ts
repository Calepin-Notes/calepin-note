import BillingGateway from '#billing/billing_gateway'
import { BillingUnavailableError } from '#exceptions/billing_errors'

/** Stands for the payment provider on a server that has no key for one: nothing is sold. */
export default class DisabledBillingGateway extends BillingGateway {
  readonly isAvailable = false

  createCustomer = this.refuse
  updateEmail = this.refuse
  openCheckout = this.refuse
  openPortal = this.refuse
  subscriptionsOf = this.refuse
  cancelAtPeriodEnd = this.refuse
  cancelNow = this.refuse
  invoiceOfPayment = this.refuse

  readEvent(): never {
    throw new BillingUnavailableError()
  }

  private async refuse(): Promise<never> {
    throw new BillingUnavailableError()
  }
}
