# Stripe Phase 3 — Account and subscription management

Phase 3 builds on `2d25cf3` and remains exclusive to Callista Digital sandbox and Vercel Preview. It introduces no new Vercel Function, production configuration, Private Jet billing, domain workflow or live billing.

## Account experience

The authenticated Account page uses the dashboard's navy-and-gold design, with a prominent flight class card and explicit free trial, paid active, complimentary lifetime, overdue, canceled and other membership states. Trial, renewal, access and cancellation dates use human-readable formatting. Monthly prices appear only for Stripe-managed memberships; lifetime complimentary accounts show no renewal or payment requirement.

Personal fields are vertical and responsive, with a verified email indicator and clear saving/success/error feedback. Membership and billing controls are grouped separately. Smart Marketing Links and Private Jet organization shortcuts are removed from Account. The founder's lifetime First Class grant and Super Admin authority are protected.

Verified subscribers with inactive membership access can still open `/dashboard/account/`, save their own profile, and recover billing. Paid tools retain their existing server-side membership requirements. The account checkpoint also links to Account and billing for recovery.

## Hosted Stripe management

Two dedicated, non-default sandbox configurations were created; the independent Callista Digital configuration was left unchanged:

| Purpose | Configuration |
| --- | --- |
| Payment methods and invoice history | `bpc_1Ui6Mz8c4pFptBOLz2VFXU9B` |
| Individual membership changes and cancellation | `bpc_1Ui6N08c4pFptBOLawNmSw2J` |

All four existing individual monthly USD Prices are allowlisted. Quantity changes, promotion code changes, customer identity edits and subscription pausing are disabled. Billing identity remains Callista Digital.

- Upgrades use `always_invoice` proration and retain the billing cycle anchor. Stripe displays exact charges, credits and effective dates before final confirmation. Higher limits require a verified paid invoice containing the current class's Price; an old class's paid invoice cannot activate an upgrade. A pending unpaid update preserves only previously confirmed access through its existing expiry.
- Decreasing the item amount schedules the lower-priced membership for period end. Current entitlements remain until Stripe's actual current Price changes. Scheduled changes appear in Account when the key can read Subscription Schedules.
- Trials use `continue_trial`; choosing a different class does not start another seven-day trial or extend the existing trial end.
- Cancellation uses `at_period_end`, with no cancellation proration. Access remains through the applicable trial/subscription period and is removed when Stripe confirms an inactive state or the existing expiry is reached.
- Payment method and invoice-history sessions use the restricted billing-only configuration. Membership sessions use specific hosted change/cancel flows.

Account first displays a class comparison with the 0/2/5/10 quiz limits and applicable tools, billing timing and data-retention disclosures. Before cancellation it offers the next lower-priced individual class where available, plus an equally accessible **Continue to Stripe cancellation** button. Launch subscribers receive a direct cancellation option. There are no forced offers, automatic discounts, free months or granted retention promotions. The retention policy exposes disabled promotion flags for a future assignment.

## Security and retained data

`POST /api/billing` accepts `{action: "portal", purpose: "payment" | "history" | "change" | "cancel"}` after the existing verified Firebase identity and fixed preview-origin checks. Customer IDs, subscription IDs, prices, quantities, coupons, configuration IDs and return URLs are never accepted from the browser. The server retrieves and validates its configured sandbox portal configuration and its exact allowlisted prices before issuing a customer-bound session. Complimentary lifetime/manual memberships cannot obtain subscription-management sessions. A final ownership/grant check also protects grants changed during portal preparation.

The existing signature-verified webhook pipeline handles plan changes using Stripe's current single-item Price. Original checkout metadata and attempt information remain immutable ownership evidence. Current plan is tracked separately, so old or duplicate events cannot restore the original class. Source, customer, subscription, price, invoice and workspace checks remain enforced, together with the synchronization lease and atomic event/audit/grant writes.

No downgrade path deletes or edits websites, quiz drafts or private leads. Features outside the new membership become unavailable according to existing restrictions. Quiz creation/saving must meet the new class limit; stored over-limit drafts remain stored. Only an explicit existing user action can delete artifacts.

## Configuration and restricted-key permissions

The following non-secret variables are configured only for `preview/multi-tenant-foundation` in Vercel Preview:

- `TPX_STRIPE_TEST_PORTAL=true`
- `STRIPE_TEST_PORTAL_CONFIGURATION=bpc_1Ui6N08c4pFptBOLawNmSw2J`
- `STRIPE_TEST_PORTAL_BILLING_CONFIGURATION=bpc_1Ui6Mz8c4pFptBOLz2VFXU9B`

Keep the existing test secret key, sandbox account/price variables and signature-verified webhook configuration from Phases 1–2. No new signing secret is needed.

**Required runtime key permissions:** add Customer Portal configuration Read (`customer_portal_read`) and Customer Portal Sessions Write (`customer_portal_session_write`) to the existing restricted test key. Stripe Dashboard may group these under Customer Portal; grant the setting that permits session creation and configuration retrieval. Continue the existing Customers, Subscriptions, Prices, Products and current Account read permissions. **Invoices Read** is required for paid-subscription verification. **Subscription Schedules Read** is needed to display the future class and date of a scheduled downgrade in Account; without it, Stripe still shows the exact schedule and the Account review notes that details must be checked in Stripe. No app-side subscription-write, cancellation-write, coupon-write, refund, payout or transfer permission is required.

Updating permissions on the existing key does not require exposing its value. If replacing the key, store the replacement only in Vercel's sensitive `STRIPE_TEST_SECRET_KEY` for Preview and this branch, then redeploy. Never paste keys into chat or source.

## Targeted validation

`node --test tests/billing-portal.test.js tests/billing-sync.test.js tests/billing.test.js` covers portal ownership/configuration/price validation, unsupported browser fields, paid upgrade verification, old-invoice rejection, pending payment, future downgrade timing, end-of-period cancellation, saved artifacts/private lead retention, inactive account recovery, lifetime/admin protection, race protection, retention limits, readable membership states and the existing signed webhook/checkout defenses.

`npm run build` passes; the existing Prompterson large-bundle warning remains unchanged. The local Account visual fixture verifies 375px layout without horizontal overflow, vertical fields, save feedback, class-limit disclosures, the optional retention alternative, and trial/paid/lifetime states. It uses synthetic data and performs no billing changes.

Stripe accepted a real sandbox membership-update Portal Session for the existing Economy test customer using the dedicated configuration. No subscription update, downgrade, payment or cancellation was confirmed during that smoke test. Runtime portal permissions and a complete hosted confirmation should be checked with a dedicated test subscriber after any required restricted-key permission update. Existing subscriber data and the founder's membership are not test fixtures to delete or cancel.

No production merge or live charge is part of Phase 3. Tax settings remain unchanged; production tax review remains a separate launch requirement.
