# Stripe billing Phase 2 — sandbox and preview only

Phase 2 builds on `8d6196f`. Verified `trialing` and paid `active` individual subscriptions can now activate their matching personal workspace. The existing completed Economy trial is reconciled from its original server-stored Checkout and Stripe subscription; no additional checkout is needed. Callista Digital remains the billing identity.

## Configured webhook

- Sandbox: Callista Digital sandbox, `acct_1UeuTd8c4pFptBOL`.
- Endpoint: `https://preview.travelprox.com/api/billing?webhook=1`.
- Endpoint ID: `we_1Ui60Z8c4pFptBOLmwSsAPqG`.
- API version: `2026-11-18.endive`.
- Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `customer.subscription.resumed`, `invoice.paid`, `invoice.payment_failed`.
- The endpoint signing secret was transferred directly into Vercel as sensitive `STRIPE_TEST_WEBHOOK_SECRET`. It was not printed or committed. `TPX_STRIPE_TEST_SYNC=true` is scoped to Preview and `preview/multi-tenant-foundation`.
- The existing webhook belonging to the independent Callista Digital site was left unchanged. No thirteenth Vercel Function is introduced: the webhook shares the existing billing function.

## Verification and access decisions

The handler disables body parsing and reads the original bounded byte stream. Stripe's maintained SDK verifies `Stripe-Signature`, the endpoint-specific secret and a 300-second timestamp tolerance before database access. Live events, unexpected accounts, unsigned requests and altered bodies cannot activate memberships. Unknown event types are ignored.

Neither a redirect query string, browser storage, a submitted plan, nor an event's claimed status grants access. Events identify a candidate subscription; the server verifies the configured Stripe account and acquires a per-workspace synchronization lease before retrieving fresh Stripe state. It then binds all of:

- The provisioned user, active personal workspace and active workspace owner/member.
- The saved checkout attempt and customer, completed test Checkout Session, client reference UID, workspace/plan/attempt metadata and exact subscription ID.
- Test-mode Customer and subscription, the single quantity-one licensed monthly USD price, matching product metadata and the existing server catalog.

Eligible trials require a valid seven-day trial window and `paid` or `no_payment_required` Checkout status. Active subscriptions require a paid, USD latest invoice belonging to the same customer and subscription. Access expires at the current subscription-item period end, bounded by the trial end for trials. Past-due, unpaid, paused, incomplete, canceled or expired states cannot retain this billing-managed access. Unsupported plan changes disable the existing test billing grant for review; this phase does not implement upgrades or downgrades.

The grant update, immutable audit entry, billing state and processed event receipt commit atomically. Duplicate event IDs do not create repeated revisions or grants. Separate equivalent events are also idempotent. A lease serializes remote reads and final writes; expired/replaced lease tokens cannot commit stale snapshots. Out-of-order events always reconcile current Stripe state, regardless of their payload status or event creation time. Stripe/Firestore failures remain retryable.

Manual, organization, promotional and lifetime complimentary grants are protected from replacement. Super Admin records are never written by billing. Only a pending unassigned membership or the exact previously bound test Stripe membership can be changed. Existing server membership restrictions remain authoritative.

## Existing subscription and customer experience

An authenticated, verified subscriber's account checkpoint can POST only `{action: 'reconcile'}` to `/api/billing`. The server uses that user's saved records, never caller-supplied customer/subscription/workspace IDs. This safely recognizes completed checkouts predating webhook installation and recovers a lost checkout response. It creates no Checkout Session or subscription.

The first confirmed activation has a server-claimed welcome receipt. Its navy-and-gold screen shows a plane taking off, bounded gold confetti, confirmed membership class, trial confirmation and end date when applicable, and **Begin My Marketing Itinerary**. Reduced motion is respected and animation can be skipped. Refreshes and returning active subscribers go directly to their dashboard; complimentary lifetime accounts retain their normal direct route.

Sign-in errors appear immediately beneath the Sign In button with an accessible alert. Sign-in shows a spinner, visible loading text and busy state, and prevents repeat submissions. Verified users no longer see unnecessary resend/refresh email-verification controls. Pending billing has its own **Check membership status** button.

## Targeted checks and manual configuration

Targeted command: `node --test tests/billing-sync.test.js tests/billing.test.js`. Coverage includes real SDK signature verification, raw-byte tampering and timestamp expiry, completed Economy trial reconciliation, paid-invoice binding, duplicate/out-of-order events, inactive statuses, lifetime/admin preservation, ownership rejection, unsupported plan changes, stale worker leases, unauthorized requests, and all Phase 1 checkout protections. `npm run build` verifies the approved member-page build; the unchanged Prompterson bundle retains its existing size warning.

The webhook and its Vercel signing secret have been configured, so no signing secret needs to be pasted into chat or source. If the runtime restricted key lacks permissions, add **Invoices: Read** for paid-active verification, in addition to the Phase 1 Customers/Checkout/Subscriptions/Products/Prices read permissions and permission to retrieve the current account. Trial confirmation does not require retrieving an invoice. The key does not need subscription-write, refund, payout or transfer permissions for synchronization.

For future secret rotation, replace `STRIPE_TEST_WEBHOOK_SECRET` with this endpoint's new sandbox signing secret in Vercel Preview for this branch and redeploy. Do not substitute a Stripe CLI signing secret or the independent site's signing secret. Stripe retries failed deliveries; use Workbench redelivery after correcting a deployment or permission issue.

No live billing, production merge, Private Jet billing, upgrade/downgrade flow, customer cancellation controls or production tax configuration is included. Risk-event handling and production launch review remain outside this sandbox assignment.
