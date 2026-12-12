# Billing module (slot, not implemented)

SPEC §9, « Préparation à l'offre payante » : version 1 has no payment. This
folder is where the billing module (Stripe) will live. Nothing here is wired:
no route, no provider, no dependency.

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

## Adding a paid plan

1. Add its name to `plans` in `@calepin/shared` (`shared/src/entities.ts`).
2. Add a migration that replaces the `users_plan_check` constraint.
3. Add its row to `planCatalogue` (`app/constants/plans.ts`).
