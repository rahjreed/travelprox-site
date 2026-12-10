# Travel Pro X launch readiness · LR3A

Scope: four founder-approved membership policies on Preview only, starting at verified LR2 `66cb07e`. LR2 and CD4 evidence remain authoritative for their completed work. No production release, live billing, DNS mutation or paid infrastructure is authorized.

## 1. Paid re-enrollment

Former subscribers with a verified canceled or incomplete-expired subscription can choose current catalog pricing on the existing customer and workspace. Checkout explicitly collects payment with no trial. Existing active, paused, overdue or ambiguous subscriptions and unsettled invoices block replacement. A transaction reserves one attempt; provider idempotency and checkout inspection prevent repeated clicks and lost responses from creating duplicate checkouts. Previous billing records are archived under the existing billing record, with a predecessor subscription binding. Reconciliation verifies the replacement checkout and paid invoice; old subscription events cannot overwrite it. Complimentary and other protected grants remain protected. No content, leads, domain reservations or account records are removed.

Validation: targeted billing, reconciliation, portal and UI regressions, including concurrent paid re-enrollment, zero trial, retained lineage, unpaid invoice rejection, protected grants and stale predecessor events. Provider acceptance remains synthetic; no billing mutations were made against Stripe.

## 2. Failed renewal grace

Verified failed renewal payments receive 72 hours from the earliest provider `invoice.payment_failed` event timestamp. Charge creation and event delivery timestamps do not set the deadline. Complete provider event history is required; truncated or unavailable evidence fails closed. Eligibility requires the same bound subscription/customer, an open attempted USD subscription-cycle invoice, a positive paid immediately preceding period, complete payment-attempt evidence, and no pending upgrade, pause, fraud or dispute. Trial conversion and initial checkout failures do not qualify. The per-invoice receipt keeps the earliest start and end across retries, duplicate/out-of-order events and manual refreshes. Entitlement expiry is enforced on reads without requiring a timer or another webhook. Successful verified payment restores paid access. Fraud/dispute events are resolved through provider Charge → Invoice Payment → Invoice → subscription bindings and block further grace. Unknown or truncated risk evidence fails closed. Saved publications, leads and reservations remain intact.

Account displays the grace deadline and existing payment recovery actions. Regression tests cover exact expiry, retry invariance, paid restoration, immutable receipts, initial/trial exclusions, foreign invoices, fraud/disputes, and immediate dispute revocation. Stripe invoice/payment/charge fields were checked against the installed SDK and [Stripe invoice reference](https://docs.stripe.com/api/invoices/object). These are synthetic tests; no live or sandbox billing mutations were performed.

## 3. One seven-day trial per customer

New enrollment reserves HMAC identifiers transactionally for the authenticated UID, verified current and original account emails, and known provider customer. Only Gmail/Googlemail's documented dot and plus aliases are normalized; unrelated providers are not merged. Available provider-bound card/bank fingerprints are added during verified reconciliation. An unrelated account cannot consume an existing reservation or historical trial. A duplicate trial discovered after payment-method verification receives no trial access, and its bound test subscription is canceled without invoicing or proration. Verified paid access is not denied because a trial identifier collides.

Before the first new trial, a resumable 50-user-per-call index imports LR2's trusted completed/consumed trial markers. Enrollment stays closed while a larger import is incomplete; retry continues it. Original billing records are never rewritten by this import. Ambiguous reservations require recovery; only a provider-verified expired attempt releases an unconsumed reservation. Historical consumption remains durable, including canceled/expired trials. Re-enrollment bypasses trial issuance entirely.

The registry contains keyed hashes and workspace/attempt references, not raw email addresses, payment fingerprints, card data or network addresses. The randomly generated key lives in server-only Firestore `trialPolicy/identityKey`; existing default-deny rules prevent client access to it, `trialClaims`, `trialHistory` and the import cursor. Back up and retain these together with billing history. Do not delete the key or consumption records as a way to reset eligibility. Support review of ownership/false positives must not erase trial history. No IP is collected or consulted, so a shared IP cannot deny eligibility. Verified identifiers reduce repeat abuse; distinct identities and payment instruments remain an inherent detection limit.

Validation: 66 targeted billing, synchronization, grace and UI tests passed, including concurrent alias claims across accounts, independent customers, historical import, raw-identifier absence, durable history, reused provider fingerprint rejection, duplicate-trial cancellation, and continued paid access. All provider mutations in these tests use in-memory doubles.

Trial follow-up validation: the full suite exposed two native-upgrade fixtures returning a partially expanded payment method. Reconciliation now hydrates such an identifier through the provider before checking customer/mode/fingerprint. The existing incidental-change tests provide the bound provider response. All 121 targeted native billing, enrollment and synchronization tests passed after this correction; identifier binding checks remain mandatory.

## 4. Launch retained website funnels

Launch can list retained migrated funnels and privately preview their saved websites and embedded quizzes. A legacy saved website can also be previewed without migrating it. The authenticated state/funnel reads retain owner/workspace checks. Private preview loads the saved draft and local quiz player; it never publishes or submits preview lead details. Itinerary guidance is omitted from this preview. The library exposes no edit/path-change controls, and authoring/publishing buttons remain disabled. Direct editor routes show the Economy upgrade path without initializing an editor.

Every funnel mutation now requires Economy or above, including save, rename, migration, duplication, unpublish and publication priority changes. Read-only migration review remains available. Existing standalone quiz allowances, creator tools and plan pricing are unchanged. Previously published content stays stored and paused under Launch; upgrading restores serving under the existing slot rules. Leads, snapshots, domain claims and account records are retained.

Validation: 49 targeted funnel, publication and integration regressions passed. API checks verify denied draft/path/publication mutations leave all retained records byte-for-byte unchanged. Legacy saved-state reads remain available without migration. The local build and both built-output checks passed. Browser checks against memory-only real handlers verified Launch's three-funnel library, disabled mutation controls, saved website/quiz preview, direct editor gating, and the separate legacy website preview. No browser console errors were reported on the migrated preview. The fixture harness supports `--launch` with or without `--prepared` to reproduce these checks.

## Final policy edge checks

A failed asynchronous payment can have a Charge created days before failure. Grace now uses the earliest provider failure event associated with the bound renewal invoice, while the per-invoice receipt still caps all retries at the original deadline. This requires test-account read access to Events, Invoice Payments, Charges and Invoices; missing permissions cannot grant grace. The asynchronous delay test verifies a full 72-hour interval after failure. Account now links eligible former subscribers directly to paid re-enrollment, and a hosted fallback expires the sole embedded re-enrollment session before creating another zero-trial attempt. The 68 targeted grace, enrollment, portal and UI regressions passed after these refinements.

## Checkpoint and remote verification

Repository: `rahjreed/travelprox-site`. Branch: `preview/multi-tenant-foundation`. Each checkpoint below was fetched/compared before a normal push, then verified with `git ls-remote` against `origin/preview/multi-tenant-foundation`. No force push or production merge was used.

| Checkpoint | Full remote commit |
| --- | --- |
| Paid re-enrollment | `c7cff321bad718f0c5de91d5556bade81be9628a` |
| 72-hour renewal grace | `b42a2ca3ba0a299b5f859f323c3dfa3848ab3471` |
| Single-trial customer ledger | `df598bf86453dd7356c6b4ef0f4ffaa584c581ed` |
| Verified payment-method hydration | `fe917b990ebf77ba4953b215b9679d2278d945b3` |
| Launch retention and private preview | `3fd2491fd10c2060b880525a7aadbf2b3ce74eac` |

## Regression verification

Final full regression run: **458 passed, 0 failed** (`npm test`), including the new asynchronous failure and paid fallback cases. Local `npm run build` passed; both `tests/integration-build.mjs` checks passed. The existing large recorder-chunk build warning remains. Browser validation used isolated in-memory workspaces and handlers, not real subscriber credentials or provider mutations. Provider billing acceptance with real test-account permissions, payment methods, invoice retries and webhook delivery remains a separate sandbox acceptance gate; production launch is still held under LR2.

## Preview deployment verification

Authenticated Vercel reads verified project `prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn`, team `team_4DmeYQFJsRmDgmNg1LLsxfid`, repository and exact Preview branch. The trial, grace, hydration and Launch checkpoints each reported `READY`, with `target: null` (Preview). Launch checkpoint deployment: `dpl_3itBKJANzDMTRMUJK9UnrkD6aCZS`, [Preview build](https://travelprox-jkwv8wczi-roger-reeds-projects.vercel.app). The final code checkpoint `dbbab4d03772330ca6fb9d56b06949b5cffbaf22` was verified on the remote branch and its exact Git-based Preview deployment `dpl_7ShEHVF4Cu7Q3TwzNbjTQvrPLeqS` reported `READY`, `target: null`, with no alias error. Its aliases include `preview.travelprox.com`. [Verified final code Preview](https://travelprox-8i1i2jeqw-roger-reeds-projects.vercel.app). No production deployment, live billing, DNS or infrastructure changes were made.
