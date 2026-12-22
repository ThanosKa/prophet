---
name: stripe-billing
description: How Prophet's Stripe checkout, webhook and credit grants work. Use when changing the webhook, checkout, the billing portal, plans, or anything that adds or removes credits.
---

# Stripe billing

Prices, plan credits and the pay-per-use model: `.claude/docs/pricing-model.md` and `apps/marketing/lib/pricing.ts`.

## Where things are

| What                                       | File (under `apps/marketing/`)                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------------- |
| Webhook                                    | `app/api/stripe/webhook/route.ts`                                                |
| Subscription checkout, top-up, portal      | `app/api/stripe/checkout/`, `app/api/stripe/checkout/credits/`, `app/api/stripe/portal/` |
| Every write that grants or removes credits | `lib/credit-grants.ts`                                                           |
| Tests that pin the credit rules            | `lib/credit-rules.test.ts`, `lib/credit-events.pins.test.ts`                     |

## Webhook

- Verify with `constructEventAsync` on the raw `request.text()`. The sync version throws on Workers.
- Stripe can deliver an event twice or out of order, so every handler must be safe to repeat.
- A failed handler returns 500 so that Stripe retries. Don't catch an error and return 200.
- `determineTierFromPrice` returns `null` for an unknown price. Log it and stop; don't guess a tier.
- On a subscription, the period dates are on the subscription **item**, not on the subscription.
- After a tier change, call `invalidateUserTierCache({ userId })`.

## Credits

Change balances from Stripe events only through `lib/credit-grants.ts`:

- `setSubscriptionCredits` sets the plan's credits when a subscription starts, and on renewal once per billing period. Renewal means `billing_reason === "subscription_cycle"`.
- `addPurchasedCredits` adds a top-up once per checkout session, and only when `payment_status` is `"paid"`. It goes to `purchasedCredits`, which never expire.
- `endSubscriptionCredits` acts only when the deleted subscription is the user's current one. It leaves purchased credits alone.

When a grant goes with another user update, do both in one `db.transaction`. Compute balances in SQL, never read, add and write back.

## Checkout

- Take the price from `TIER_CONFIG` or `PURCHASED_CREDITS` on the server. Never trust a price sent by the client.
- A user with a live plan (`hasLivePlan`) gets 409 `SUBSCRIPTION_EXISTS`, so nobody pays for two.

## Local testing

`stripe listen --forward-to localhost:3000/api/stripe/webhook`, with the secret it prints as `STRIPE_WEBHOOK_SECRET`.
