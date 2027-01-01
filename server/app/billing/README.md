# Billing module (Stripe)

SPEC §9, issue #503. The paid plan is sold through Stripe Checkout with
**Managed Payments**: Stripe is the seller of record, bills the customer and
handles the taxes of each country. The card never goes through this app: the
server only answers the address of a Stripe page, and the app opens it.

Without the four `STRIPE_*` variables nothing is sold: the routes answer 503
`E_BILLING_UNAVAILABLE` and the rest of the app is unchanged.

## How it works

| Piece                                                                   | Location                                                                         |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Payment provider: contract, Stripe, and the one that refuses            | `billing_gateway.ts`, `stripe_billing_gateway.ts`, `disabled_billing_gateway.ts` |
| Choice of the provider at boot                                          | `providers/billing_provider.ts`, `config/billing.ts`                             |
| From subscriptions to `users.plan` and `users.plan_expires_at`          | `subscription_service.ts`, `app/helpers/billing.ts`                              |
| `POST /api/billing/checkout` `{ interval }`, `POST /api/billing/portal` | `app/controllers/billing_controller.ts` (session only)                           |
| `POST /api/billing/webhooks`                                            | `app/controllers/billing_webhooks_controller.ts` (signature only)                |
| Nightly check at 03:00                                                  | `app/jobs/reconcile_subscriptions.ts`                                            |
| Customer of each account, ids of the events handled                     | `billing_customers`, `billing_events`                                            |

`users.plan` and `users.plan_expires_at` are the only contract with the rest
of the app, read by `PlanService`.

An event only says that something changed for a customer. The server then reads
all the customer's subscriptions again from Stripe, so repeated, late or
disordered events lead to the same state. The id of an event is kept with the
change it made; on a failure neither is, the answer is an error, and Stripe
sends the event again. The nightly job does the same for every customer, for
the events that never came.

## Until when the plan runs

| Subscription                      | End of the plan                                              |
| --------------------------------- | ------------------------------------------------------------ |
| Paid and renewing                 | End of the period + 2 days (`renewalMarginDays`)             |
| Paid, set to end                  | The day it ends                                              |
| Renewal refused                   | Start of the new period + 14 days (`failedPaymentGraceDays`) |
| Unpaid for good, paused           | At once                                                      |
| Cancelled                         | The day it was cancelled                                     |
| Refunded in full (current period) | At once: the server also cancels the subscription            |
| First payment never made          | No plan                                                      |

A partial refund, or the refund of an older period, changes nothing. A dispute
changes nothing either: with Managed Payments, Stripe handles it.

**Given by hand**: an account with `plan = 'pro'` and no `plan_expires_at` has
the plan for good; payments never touch it and it cannot buy. To give the plan
to an account that already paid once, leave the date empty: the nightly check
would write one over.

**Deleted accounts**: the request stops the renewal; the purge, 30 days later,
ends the subscription before erasing anything, and waits for the next night if
Stripe does not answer. Cancelling the deletion does not renew the
subscription: the user does it in the portal.

## Setting up Stripe

Do all of it in a **sandbox** first, then again in live mode.

1. Ask for Managed Payments in the dashboard. Without it, Stripe refuses every
   checkout of this app.
2. Create one product with a tax code of the software-as-a-service family that
   Managed Payments accepts, and two recurring prices in euros, by the month
   and by the year, **tax included**.
3. Customer portal: allow changing the card, reading invoices, cancelling **at
   the end of the period**, and switching between the two prices.
4. Retries of failed payments: end them **within 14 days**, by **cancelling the
   subscription**.
5. Add a webhook endpoint at `https://<app domain>/api/billing/webhooks`, with
   these events: `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`,
   `charge.refunded`.
6. Fill `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (of that endpoint),
   `STRIPE_PRICE_MONTHLY` and `STRIPE_PRICE_YEARLY`. Some without the others
   stop the server at boot. The `worker` service needs them too.

On a local server, `stripe listen --forward-to
localhost:3333/api/billing/webhooks` relays the events and prints the webhook
secret to use.

## The end of a paid plan

`users.plan` stays `pro` and `users.plan_expires_at` holds the date it ends:
the billing module never writes `free` back. `PlanService` falls back to the
free plan by itself, and that date decides what follows:

- **At once**: a new image over 1 MB or over 50 MB in total is refused, and a
  new MCP token beyond the free cap too. Nothing is deleted: notes, images and
  tokens already there keep working.
- **After 30 days** (`historyGraceDays`): the history goes from 500 to 50
  versions per note, at the next write of the note or by the nightly
  `PurgeExcessRevisions` job (`node ace revisions:purge-excess`).

## Opening the paid plan

`users.unlimited_access_tokens` marks the accounts created before the paid
plan: no cap on their MCP tokens, on any plan. It is on by default until then.
On opening day, a migration turns the column default to `false`, and
`User.assignId` (`app/models/user.ts`) sets `false` as well; existing rows
are left alone. From that day a new free account holds 2 tokens at most.

Two things to check before that day:

- **Installed apps**: a version released before the Pro plan was known (issue
  #502) reads a cached `pro` profile as invalid, and opens signed out when
  offline. Release this version well before the plan opens.
- **Disk space**: the history is not counted in the image quota. A Pro account
  can hold 2 GB of images, plus up to 500 full copies of each note in the
  database, and so in every backup.

## Adding another plan

1. Add its name to `plans` in `@calepin/shared` (`shared/src/entities.ts`).
2. Add a migration that replaces the `users_plan_check` constraint, and
   `attachments_size_bytes_check` if its files may be larger than 10 MB.
3. Add its row to `planCatalogue` (`app/constants/plans.ts`). The app reads
   the image limits from the profile (`AuthUser.attachmentLimits`).
