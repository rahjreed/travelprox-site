# Stripe Phase 3B — Native sandbox membership management

Builds on `dd10b4f`. Available only in Vercel Preview with the existing Callista Digital sandbox configuration and `TPX_STRIPE_TEST_NATIVE=true`. No live billing, embedded checkout, card entry, Private Jet billing or production merge.

## Delivered

Account now offers native flight-class comparison, Stripe-calculated upgrade quotes, scheduled downgrades, period-end cancellation, optional lower-class retention alternatives, invoice history, invoice details and Stripe-hosted PDF downloads. Existing subscription status, renewal dates and scheduled-change summaries remain visible. Payment methods remain in Stripe; the existing hosted portal is an explicit fallback.

Every change requires a five-minute server-stored quote and a separate checked confirmation. The review shows current/proposed class, monthly prices, exact prorated charges and credits, amount due now, effective date, existing trial end and feature/quiz-limit changes. Stripe invoice lines are available for inspection. Trial upgrades show zero due now and the previewed future invoice. Existing trial dates are preserved; no new trial is granted.

Downgrades use a two-phase Subscription Schedule: current class through period end, then the selected lower class with release after one monthly period. Cancellation stops renewals at period end with no cancellation proration. A reviewed new operation can replace an existing scheduled class change. Websites, quizzes and leads are retained; existing membership restrictions govern future use.

Verified upgrades produce a one-time server receipt and a navy-and-gold flight-class celebration with gold particles, badge, newly unlocked features, optional sound and skip/reduced-motion support. Buying an upgrade never awards marketing XP.

## Security and retries

Existing Firebase verification, fixed preview-origin checks, workspace ownership, completed Checkout binding, customer metadata, exact server-side Price catalog and signed webhook synchronization are reused. The browser supplies only a plan enum, operation kind and opaque quote ID; it cannot supply prices, customer IDs, entitlements or amounts. Lifetime complimentary memberships and Super Admin authority are protected.

Confirmation rechecks the fresh subscription fingerprint and exact Stripe quote. A transactional operation reservation, short execution lease and stable Stripe idempotency keys prevent duplicate submissions and support lost-response retries. Resume uses the original confirmed operation, never a second purchase. Ambiguous operations older than 20 hours require review before further financial changes. After an error, retry the same operation; payment/history portal fallback remains available. Financial portal changes are blocked while a native operation is executing.

Only the existing verified synchronization path grants access. Paid upgrades require verified billing for the new Price; incomplete payments do not unlock higher limits. Trial upgrades retain verified trial access. Invoice pagination and detail retrieval validate customer ownership, and download URLs are restricted to Stripe HTTPS hosts. Raw card information is never collected or stored.

## Required Stripe configuration

On the existing **sandbox restricted runtime key**, add:

- Subscriptions **Write** (`subscription_write`).
- Subscription Schedules **Write** (`subscription_schedule_write`) and Read.
- Invoices **Read** (`invoice_read`), including invoice previews, listing and line items.

Retain existing Customers, Prices, Products, Account and Subscriptions read permissions, Customer Portal configuration Read and Customer Portal Sessions Write for fallback. No coupon, refund, payout, transfer or card permission is needed. Update key permissions in Stripe without exposing its value. If replacement is required, store it only in sensitive Vercel Preview `STRIPE_TEST_SECRET_KEY`, then redeploy.

`TPX_STRIPE_TEST_NATIVE=true` is configured for the preview branch. Existing webhook endpoint/events and signing secret remain unchanged. No automatic retention discounts or free months are enabled. Complex discounted/taxed/manual-invoice subscriptions use the hosted fallback.

## Validation and limits

- 56 targeted tests pass: `node --test tests/billing-native.test.js tests/billing-portal.test.js tests/billing-sync.test.js tests/billing.test.js`.
- Production build passes; the existing Prompterson bundle-size warning remains.
- Native 375px browser fixture verifies exact-cent review, disabled confirmation before consent, one submission after confirmation, invoice details/PDF controls and upgrade celebration. It is synthetic and performs no Stripe mutations.
- Real Stripe read-only previews for the existing Economy trial confirm a Business Class future invoice of $39 with the trial retained, and no upcoming cancellation invoice. No existing subscriber upgrade, downgrade or cancellation was confirmed for testing.

After updating restricted-key permissions, a dedicated disposable sandbox subscriber should exercise native financial confirmation and webhook completion. This remains a manual end-to-end acceptance step; automated API tests and read-only Stripe previews do not establish successful real financial mutation. Never use the founder's lifetime grant or cancel the existing verified Economy account merely as a fixture.
