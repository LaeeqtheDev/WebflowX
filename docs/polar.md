# Taking payments with Polar

Stripe does not support businesses based in Pakistan, so Stripe Checkout (`convex/stripe.ts`) is
written but cannot be switched on. Polar can: it is a **merchant of record**, so it takes the
customer's money, handles VAT and sales tax, and pays us out through Stripe Connect, which *is* open
to Pakistan.

Both are wired up. `billing.get` reports whichever is configured and the app follows it, so nothing
has to be migrated if Stripe ever becomes an option.

## Settings to add in Convex

Run `npx convex env set NAME value` for each, or paste them into the Convex dashboard. **Do this in
the sandbox deployment first.**

| Name | Value |
|---|---|
| `POLAR_ACCESS_TOKEN` | your Polar organisation access token — **never commit it, never paste it in chat** |
| `POLAR_WEBHOOK_SECRET` | from the webhook you create below, starts `whsec_` |
| `POLAR_SERVER` | `sandbox` while testing, `production` when you go live |
| `POLAR_PRODUCT_STARTUP_MONTH` | `94a08f4f-3a99-4749-b7da-3765f3a0dddc` |
| `POLAR_PRODUCT_STARTUP_YEAR` | `cd9aae39-5152-4b46-aa8f-304eb90ef1e0` |
| `POLAR_PRODUCT_GROWTH_MONTH` | `aac498a3-cdb6-4829-a806-14ba683d2561` |
| `POLAR_PRODUCT_GROWTH_YEAR` | `6f05e598-c9bd-4fea-b3dd-e9625ad97f71` |
| `POLAR_PRODUCT_ENTERPRISE_MONTH` | `d951c3ad-1332-4150-835e-efd5f18deda6` |
| `POLAR_PRODUCT_ENTERPRISE_YEAR` | `7a2cfda9-e7e8-463d-a49b-bfdbc51e542a` |

Those six ids are the **production** products. Sandbox products have different ids, so when you
create them there, use those instead until you switch `POLAR_SERVER` to `production`.

Nothing switches on until `POLAR_ACCESS_TOKEN` and the three monthly products are set. Until then
the app behaves exactly as it does now, and the Plans screen still says billing is not set up.

## The webhook

In Polar: **Settings → Webhooks → Add endpoint**.

- **URL:** `https://<your-convex-deployment>.convex.site/polar/webhook`
  (the same host as the other integrations; find it in the Convex dashboard)
- **Format:** Raw / Standard Webhooks
- **Events:** everything beginning `subscription.`, plus `refund.created`, `refund.updated`, `order.refunded`, `dispute.created` and `dispute.updated` so refunds and chargebacks show on the owner's billing screen — created, active, updated, canceled, revoked,
  uncanceled. Orders are acknowledged and ignored; the subscription is what decides a workspace's plan.
- Copy the signing secret into `POLAR_WEBHOOK_SECRET`.

Signatures are checked before the body is read, and a request more than five minutes old is refused
whatever it says, so a captured webhook cannot be replayed later.

## How a plan gets applied

1. The owner picks a plan; `polar.createCheckout` opens a Polar checkout carrying
   `metadata.workspaceId`.
2. They pay. Polar sends `subscription.active` to the webhook.
3. The plan comes from the product id, matched against the settings above. If a product was made in
   Polar and not yet added here, its own `plan` / `interval` metadata is used instead — which is why
   every product carries those two keys.
4. `billing.applySubscription` writes the plan, the interval, the period end and the status.
5. Cancelling puts the workspace back on **Free**. Content is kept; only creating past the Free
   limits is blocked.

## Testing before real money

1. Set `POLAR_SERVER=sandbox` with the sandbox token and sandbox product ids.
2. Upgrade a test workspace and pay with a Polar sandbox test card.
3. Check the workspace's plan changed, then cancel from **Manage billing** and check it returns to Free.
4. Only then switch to the production token, the ids above, and `POLAR_SERVER=production`.

## Still unanswered

- **Does the payout onboarding accept a Pakistan-resident individual with no company?** This is the
  one thing that decides whether any of this earns money. It is settled in Polar's identity and
  payout step, not in the product list.
- **Are the prices tax-exclusive?** If Polar adds VAT on top, a European customer's $49 stays $49 to
  us. If it is inclusive, roughly $40 of it is ours and the pricing page overstates the rest.
- **Does the 14-day trial hold without a card?** The pricing page promises "14-day free trial, no
  card". If Polar asks for a card anyway, change the page rather than leave the claim standing.
