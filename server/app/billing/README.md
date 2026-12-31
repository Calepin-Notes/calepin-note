# Billing module (slot, not implemented)

SPEC §9: the limits of the free and Pro plans are applied (issue #502), but
there is no payment yet. This folder is where the billing module (Stripe,
issue #503) will live. Nothing here is wired: no route, no provider, no
dependency.

## What it will do

- Start a checkout for a paid plan and open the customer portal.
- Receive Stripe webhooks and turn them into the two plan fields of an
  account: `users.plan` and `users.plan_expires_at`. Those fields are the
  only contract with the rest of the app.
- Never decide an entitlement itself: `PlanService`
  (`app/services/plan_service.ts`) reads `plan` and `plan_expires_at`, and a
  paid plan past its expiry falls back to the free plan there.

## Where things will go

| Piece                                                                            | Location                                                                                                   |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Stripe client wrapper (abstract class + implementation, bound in a provider)     | `app/billing/billing_gateway.ts`, `app/billing/stripe_billing_gateway.ts`, `providers/billing_provider.ts` |
| Plan changes written from webhook events (through the owner scope)               | `app/billing/subscription_service.ts`                                                                      |
| Webhook controller (signature checked with the raw body, idempotent by event id) | `app/controllers/billing_webhooks_controller.ts`                                                           |
| Webhook route, outside session auth and CSRF                                     | `start/routes/billing.ts`: `POST /api/billing/webhooks`                                                    |
| Checkout and portal routes for the signed-in user                                | `start/routes/billing.ts`: `POST /api/billing/checkout`, `POST /api/billing/portal`                        |
| Secrets (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`)                           | `start/env.ts`, `.env.example`                                                                             |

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
