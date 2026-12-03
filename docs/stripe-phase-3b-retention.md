# Phase 3B — Cancellation preferred fare

Builds on verified native billing commit `5e0544b`. Sandbox and Vercel Preview only; Callista Digital remains the billing identity.

## Subscriber experience

Cancellation now offers **Keep your seat at 50% off** in the existing navy-and-gold modal. Subscribers can instead explore lower-priced flight classes or proceed directly to cancellation. Reviewing the offer does not redeem it. A separate unchecked acceptance box is required before submission.

| Class | Three discounted monthly renewals | Regular monthly renewal afterwards |
| --- | --- | --- |
| Launch | $3.50 | $7 |
| Economy | $9.50 | $19 |
| Business Class | $19.50 | $39 |
| First Class | $29.50 | $59 |

The review discloses the start and regular-price return dates, current class, unchanged features/limits, unchanged trial end and once-per-subscriber policy. No charge, refund or credit is created upon acceptance. The discounted cycles start at the next monthly renewal (the original trial end for a trialing subscription); the already-paid current period is not repriced. Payment retries concern the same monthly invoice and do not create additional discounted cycles.

Account shows the retained fare and regular-price return date. Native plan changes preserve the remaining 50% offer at the selected class's regular price without restarting its original window. Scheduled downgrades remain supported. A pending paid upgrade cannot acquire higher limits through the retention schedule: the schedule is rebuilt only after existing verified upgrade synchronization confirms payment/access. Direct cancellation releases the schedule and retains normal period-end cancellation behavior.

The offer does not stack with another promotion, overwrite a pre-existing unrelated schedule, or apply to inactive/problem subscriptions. Existing management/cancellation options remain available for those accounts. Complimentary lifetime memberships are excluded. Super Admin records, all subscriber artifacts and marketing XP remain untouched.

## Stripe implementation

Created the fixed sandbox coupon `tpx_retention_50_3_cycles_test_v1` in Callista Digital sandbox `acct_1UeuTd8c4pFptBOL`. It is 50% off, repeating for three months, and carries TPX retention-purpose metadata. The runtime retrieves and validates these immutable financial terms; the browser never supplies coupon IDs, amounts, percentages or duration.

A verified Subscription Schedule has an undiscounted current/trial phase, a three-month renewal window with the coupon, then an explicitly undiscounted regular-price phase before release. Month-end anchors are preserved. Applying the coupon only in the paid phase avoids consuming its duration during a free trial. Stripe's schedule and finite coupon duration enforce expiry without waiting on a webhook counter or requiring invoice-write permissions.

Fresh schedule and subscription retrieval verifies owner/customer/subscription bindings, exact phases/Prices/quantities/discounts, release behavior, original trial end and absence of a pending upgrade before success. Existing signed subscription/invoice webhooks continue synchronizing entitlements. No new webhook events or signing secrets are required.

`billingRetention/{uid}` is a durable server-only redemption record independent of plan, checkout attempt and subscription ID. An atomic reservation shares the existing native financial-operation lock. Stable per-quote Stripe idempotency keys and resumable leases protect concurrent acceptance, refresh and lost responses. The subscriber cannot redeem again after changing class, canceling or reactivating. Ambiguous partial operations remain resumable; they never display success before fresh Stripe verification.

Native changes during the offer rebuild the remaining schedule using the original boundaries. An already-active Stripe discount ID is reused rather than reapplying a coupon and restarting its expiry. Existing quote validation, fixed proration dates and confirmed upgrade verification remain in use.

## Permissions and manual configuration

Add **Coupons Read** (`coupon_read`) to the existing sandbox restricted runtime key. Coupon creation was performed during setup; **Coupons Write is not needed by the application**. Existing Subscriptions Write, Subscription Schedules Read/Write, invoice read, customer/catalog read and optional portal permissions remain sufficient. No invoice-write, refund, payout, transfer, promotion-code or raw-card permissions are requested.

No new environment variables are needed. The existing native/sandbox/preview gates apply. Tax configuration remains unchanged. If the key is replaced, store it only in the sensitive Vercel Preview `STRIPE_TEST_SECRET_KEY`; never put its value in chat or source.

## Targeted verification

88 billing tests pass: `node --test tests/billing-native.test.js tests/billing-portal.test.js tests/billing-sync.test.js tests/billing.test.js`. Added coverage includes all four exact discounted prices, explicit consent, trial preservation, normal-price phase, month-end billing, once-per-subscriber checks across class/reactivation, concurrent redemption, invalid coupon/client fields, lifetime/admin/XP protection, failed verification/retry, downgrade/cancellation preservation and payment-gated retained upgrades.

`npm run build` passes; only the existing Prompterson chunk-size warning remains. The 375px browser fixture verifies $9.50 pricing, dates, trial explanation, downgrade/direct-cancellation choices, disabled acceptance before consent, one submission after acceptance and no horizontal overflow. This fixture uses synthetic responses.

The sandbox coupon was created and verified in Stripe. A disposable customer and trial subscription were created for compatibility testing, then marked cancel-at-period-end with no immediate charge. The connector did not expose schedule creation in its operation search, so no complete real Stripe retention schedule or three-renewal lifecycle was executed. After adding Coupons Read, accept the offer on a disposable authenticated preview subscriber and inspect the future Stripe phases/invoices (ideally using a test clock). This remains manual acceptance work; unit/fixture verification is not represented as live end-to-end proof. Existing subscriber and founder memberships were not mutated.

No production merge, live billing or Phase 3C work is included.
