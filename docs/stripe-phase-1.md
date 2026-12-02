# Stripe billing Phase 1 — preview only

Phase 1 adds individual, monthly, Stripe-hosted subscription Checkout to the existing verified account checkpoint. It uses the existing server membership catalog and Firebase authentication. Checkout completion never activates a membership, changes a grant, or changes Super Admin authority. Full signed webhook-driven subscription synchronization is required in the later billing phase before paid access or production billing.

## Sandbox catalog configured

Account: **Callista Digital sandbox**, `acct_1UeuTd8c4pFptBOL`. All four products and prices were retrieved and verified with `livemode: false`, USD, active, licensed, monthly billing, interval count 1. Each Checkout Session sets a seven-day trial on the server. No tax calculation is enabled, as requested for this test phase.

| Individual plan | Monthly USD | Preview environment variable | Sandbox Price ID |
| --- | ---: | --- | --- |
| Launch | $7 | `STRIPE_TEST_PRICE_LAUNCH` | `price_1Ui3g18c4pFptBOLnJ8ugGme` |
| Economy | $19 | `STRIPE_TEST_PRICE_ECONOMY` | `price_1Ui3gL8c4pFptBOLb8085wmI` |
| Business Class | $39 | `STRIPE_TEST_PRICE_BUSINESS` | `price_1Ui3gU8c4pFptBOLasUg28WF` |
| First Class | $59 | `STRIPE_TEST_PRICE_FIRST` | `price_1Ui3gh8c4pFptBOLmWItt8LL` |

## Required manual configuration

The Stripe connector can manage the sandbox catalog but does not supply a runtime API credential. **The preview intentionally fails closed until the restricted test key is configured.** Do not paste credentials into chat, source files, reports, or browser code.

1. In Callista Digital sandbox, create a restricted test API key (`rk_test_...`). Give this service only: Checkout Sessions write (including read/list), Customers write (including read), Prices read, Products read, Subscriptions read, and permission to retrieve the current Account for account-ID verification. No direct charge, refund, payout, or transfer permission is needed. The Checkout Session API requires `checkout_session_write`; this phase does not directly create or mutate subscriptions.
2. Add it to Vercel project **travelprox** as **`STRIPE_TEST_SECRET_KEY`**, a Secret/sensitive variable targeting **Preview**, scoped to Git branch **`preview/multi-tenant-foundation`**. Never use `VITE_` or other client-visible prefixes. Never select Production.
3. Redeploy that preview branch after saving the key. Existing deployments do not receive newly added variables.
4. Use a verified, provisioned account with a pending `source: none` membership at `https://preview.travelprox.com/auth/account/`. The founder account is intentionally ineligible. Use Stripe test payment details only. Confirm seven days free and the selected monthly price, then confirm return to the pending account checkpoint. Access remains pending in Phase 1.

The following non-secret variables are already configured on that preview branch: `TPX_STRIPE_TEST_CHECKOUT=true`, `STRIPE_TEST_ACCOUNT_ID=acct_1UeuTd8c4pFptBOL`, and the four Price ID variables above. All four must be present and distinct. The server also requires `VERCEL_ENV=preview` and a test-prefixed key; live keys and production execution are rejected. Return URLs and the checkout POST origin are fixed to the stable preview domain.

## Flow and safeguards

- Registration preserves an allowlisted individual plan selection and otherwise uses the existing sign-in and email verification flow. The account checkpoint continues provisioning idempotently and redirecting active members to the approved dashboard.
- `GET /api/billing` returns only own enrollment readiness and checkout status. `POST /api/billing` accepts only `{plan}` after verified Firebase authentication and exact same-origin validation. Private Jet and caller-supplied Price IDs, amounts, quantities, trial lengths, workspace IDs, and return URLs are rejected.
- On creation the server verifies the Stripe account, test mode, active Price and Product, exact catalog amount, USD currency, monthly licensed billing, and product-to-plan metadata. Quantity is fixed at one. Promotion codes and adjustable quantities are not enabled.
- Only the authenticated user's personal workspace can enroll. Any existing managed grant is protected, including lifetime complimentary First Class, subscriptions, promotions, affiliates and organization seats. Suspended workspaces cannot enroll. Checkout never writes to entitlements or platform roles.
- A transaction reserves one durable attempt under `workspaces/{personalWorkspaceId}/billing/test`. Stripe customer/session creation happens outside retried Firestore transactions with stable idempotency keys. Concurrent clicks, tabs and retries reuse the same customer and open Checkout Session. Changing plans while checkout is open is blocked. No browser local storage controls billing state.
- Existing Stripe subscriptions, including canceled or paused trials on the linked customer, block enrollment. A previous completed Checkout also blocks a second trial. Expired, uncompleted sessions can start a fresh attempt using the same customer. An ambiguous attempt older than 20 hours requires review rather than risking reuse after Stripe's idempotency retention window.
- Duplicate checks cover the application's authenticated account and linked Stripe customer. They do not claim to identify a person across separately registered Firebase accounts or unrelated manually created Stripe customers.
- Completion is retrieved from Stripe using the server-stored, ownership-checked session ID. URL query strings cannot confirm payment or grant access. A completed sandbox checkout is recorded as used, while membership remains pending. Errors and public responses never expose API keys or raw upstream error details.

## Targeted verification

`node --test tests/billing.test.js` covers catalog/trial consistency, test-only gating, price validation, concurrent creation, retry recovery, expiry, subscription conflicts, completion without access, founder lifetime and Super Admin preservation, invalid requests, foreign sessions, tenant isolation, suspension, authentication, origin checks, production rejection, and missing-key behavior.

`npm run build` succeeds. The existing Prompterson large-chunk warning remains; its capture, audio, recording and export engines are unchanged. No dashboard design, Private Jet billing or No Time to Share changes are included.

A real Stripe sandbox API smoke test accepted subscription Checkout with the Economy price, seven-day trial, flexible billing, the test return URLs and no tax calculation. The session reported `livemode: false`, `amount_total: 0`, and no subscription before completion. No payment details were submitted and no live charge was created. This does **not** substitute for the authenticated browser-to-backend checkout test after the runtime key is added.

## Boundaries for the next assignment

No live billing, production merge, Private Jet checkout, upgrades, downgrades, cancellation/portal flow, or webhook-driven entitlement changes are implemented. Lifecycle, invoice, refund/dispute and relevant fraud webhook handling must be designed and verified before a production launch. Review Stripe Tax settings and registrations before production; tax collection is deliberately off for this sandbox phase.
