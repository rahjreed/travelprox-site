# Travel Pro X launch readiness · LR3A

Scope: four founder-approved membership policies on Preview only, starting at verified LR2 `66cb07e`. LR2 and CD4 evidence remain authoritative for their completed work. No production release, live billing, DNS mutation or paid infrastructure is authorized.

## 1. Paid re-enrollment

Former subscribers with a verified canceled or incomplete-expired subscription can choose current catalog pricing on the existing customer and workspace. Checkout explicitly collects payment with no trial. Existing active, paused, overdue or ambiguous subscriptions and unsettled invoices block replacement. A transaction reserves one attempt; provider idempotency and checkout inspection prevent repeated clicks and lost responses from creating duplicate checkouts. Previous billing records are archived under the existing billing record, with a predecessor subscription binding. Reconciliation verifies the replacement checkout and paid invoice; old subscription events cannot overwrite it. Complimentary and other protected grants remain protected. No content, leads, domain reservations or account records are removed.

Validation: targeted billing, reconciliation, portal and UI regressions, including concurrent paid re-enrollment, zero trial, retained lineage, unpaid invoice rejection, protected grants and stale predecessor events. Provider acceptance remains synthetic; no billing mutations were made against Stripe.

## 2. Failed renewal grace

Verified failed renewal payments receive 72 hours from the earliest provider Charge failure timestamp. Eligibility requires the same bound subscription/customer, an open attempted USD subscription-cycle invoice, a positive paid immediately preceding period, complete payment-attempt evidence, and no pending upgrade, pause, fraud or dispute. Trial conversion and initial checkout failures do not qualify. The per-invoice receipt keeps the earliest start and end across retries, duplicate/out-of-order events and manual refreshes. Entitlement expiry is enforced on reads without requiring a timer or another webhook. Successful verified payment restores paid access. Fraud/dispute events are resolved through provider Charge → Invoice Payment → Invoice → subscription bindings and block further grace. Unknown or truncated risk evidence fails closed. Saved publications, leads and reservations remain intact.

Account displays the grace deadline and existing payment recovery actions. Regression tests cover exact expiry, retry invariance, paid restoration, immutable receipts, initial/trial exclusions, foreign invoices, fraud/disputes, and immediate dispute revocation. Stripe invoice/payment/charge fields were checked against the installed SDK and [Stripe invoice reference](https://docs.stripe.com/api/invoices/object). These are synthetic tests; no live or sandbox billing mutations were performed.
