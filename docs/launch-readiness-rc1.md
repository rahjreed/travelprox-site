# TPX Preview release-candidate readiness — RC1

**December 12, 2026: in progress.** Scope starts with outstanding real Stripe sandbox 3DS/return acceptance. [LR3B required acceptance](launch-readiness-lr3b.md) remains complete; its tests and fixtures are not reopened. No production deployment, live billing, DNS changes, paid infrastructure or unrelated work is authorized.

## Payment-method 3DS2 — actual Preview acceptance passed

Application baseline `972881b74360a50ed693f0575ed14e5de39d37ca`, previously remote-verified and READY Preview `dpl_DCgk7JuqbGqyQg6TxqH6GqZk2oLp`. Reused the approved active Economy subscriber `rahjreedfx@gmail.com`, exact existing customer `cus_VnXQgE3c8H78bU` and subscription `sub_1Ulwdn8c4pFptBOL8vfuTx1F`. The original `alarmguyindy@gmail.com` subscriber was not used for mutation.

Used TPX Account → Manage payment method, not a standalone provider fixture. The owner explicitly approved saving Stripe's documented test card ending 3155, cancellation/success checks and restoration of the exact original default. No real payment information or optional Link identity was supplied. [Stripe SetupIntent testing](https://docs.stripe.com/payments/payment-element/migration?integration-path=future) · [3DS sandbox challenge behavior](https://docs.stripe.com/payments/3d-secure/authentication-flow).

| Check | Actual provider/UI result |
| --- | --- |
| Initial binding | Test-only off-session SetupIntent `seti_1Ulxi48c4pFptBOLObcQlAyi`, TPX operation `0e03920b-e2fe-4996-b726-4ed2b9ee9ac2`, correct customer/workspace. Original subscription active Economy, no trial/schedule/pending update, Visa 4242 `pm_1Ulwdk8c4pFptBOLVGcGmxTx`. |
| Challenge cancellation | Actual **3D Secure 2 Test Page**, expected Callista Digital sandbox merchant. Cancel returned TPX's authentication error and restored retry controls. Attempt `setatt_1UlxlS8c4pFptBOLimdMt6j4` failed with `setup_intent_authentication_failure`, 3DS result failed/rejected, version 2.1.0; intent returned to requires_payment_method. Provider read confirmed original default, active Economy and original invoice unchanged. |
| Retry and success | Retried the same SetupIntent, completed the real sandbox challenge. Provider attempt `setatt_1UlxmI8c4pFptBOLdBbTXfPH` succeeded at **21:24:26 UTC**, authentication flow challenge, result authenticated, version 2.1.0. TPX displayed **VISA 3155 / Payment method successfully updated** only after server verification; provider read confirmed new default `pm_1UlxmI8c4pFptBOLDabrng64`. |
| Restoration | Verified original 4242 method still attached to the same sandbox customer, restored only subscription default_payment_method through the provider, independently retrieved the subscription, and reopened TPX's manager to observe **VISA 4242** again. Same active Economy subscription, item/Price, period and initial invoice; no new charge, trial, plan change or schedule. No method or receipt was deleted. |

[Sanitized actual SetupIntent evidence](evidence/rc1-3ds-setup-2026-12-12.json) is separate from existing simulated controller/security tests. No regression suite was rerun. A browser bridge limitation prevented pointer activation of the nested challenge button; observed keyboard focus and Enter completed the same visible sandbox control. This is not an application 3DS failure.

**Coverage limit:** `confirmSetup` uses `redirect: if_required`. This card challenge completed inline at the same Account URL, which is correct behavior; no top-level issuer redirect, paid Checkout challenge or redirect-return acceptance is inferred. The fixed return URL and parameter-stripping/server-owned operation logic were inspected in source, not counted as executed redirect evidence.

## Paid Checkout 3DS/return — next authorized check

The owner explicitly authorized canceling only the second subscriber's sandbox subscription and performing supported **Economy $19 paid re-enrollment, no second trial**, retaining its original workspace/content/history. Both approved active subscribers correctly block another enrollment while active; this authorized lifecycle avoids bypassing that guard or inventing a new identity. No cancellation or new payment is claimed by the setup evidence above. Actual execution and final Checkout confirmation/return results follow in the next checkpoint.

## Validation and remaining boundaries

This checkpoint changes documentation/evidence only: reviewed provider objects and actual UI, checked evidence consistency and `git diff --check`. Physical iOS/Android acceptance, other release-candidate operational gates and LR3B supplemental cases remain separate. No completed CD4/timing fixture, membership policy or subscriber content was changed. Commit/push and exact Preview deployment verification are required for each completed checkpoint.

## Authorized Checkout continuation — repeat paid recovery defect

The setup evidence checkpoint `164382d32334801aa744ed5e78aa8394f7af1ce4` was pushed/remote-verified and READY on exact Preview `dpl_FSVrCYhbU8J1kAV8tih3zpeWeWm6`, target null, correct branch/alias. The owner then explicitly authorized canceling the second subscriber's sandbox subscription and supported $19 paid re-enrollment with no trial, preserving its workspace/history.

Canceled only `sub_1Ulwdn8c4pFptBOL8vfuTx1F` with `invoice_now: false`, `prorate: false`. Stripe confirmed canceled, test-only, same customer, original default and original invoice, canceled/ended epoch `1797111015`. TPX Refresh showed Cancelled and its Paid re-enrollment entry. That entry retained the approved verified identity and original workspace, offered payment due now/no trial. Selected Economy and requested embedded checkout once: TPX returned **Checkout is already complete. Check membership status for verified activation.** A subsequent membership check returned the paid recovery selector, without activation. No new Checkout or charge was created by the blocked request.

**Observed defect:** `createReenrollment` treated any historical attempt whose purpose was reenroll as an unfinished current recovery, even after its paid subscription had activated and was later canceled. It found the old completed session and blocked another recovery; it also preferred the older predecessor ID over the most recent bound subscription. This is a second paid re-enrollment lineage defect, not trial eligibility or membership-policy behavior.

Narrow correction: only reuse a reenrollment attempt while it has no bound subscription; a verified newly canceled paid subscription starts a new archived attempt with that most recent subscription as predecessor. Pending checkout reuse/completion guards remain intact. Existing active/ambiguous subscriptions, unpaid invoices, protected grants, owner/mode validation, provider idempotency and zero additional trials remain enforced. No stored subscriber record is edited outside the existing supported workflow and no ledger is reset.

Simulated validation required by this newly observed fix: **67 billing/enrollment, synchronization and portal tests passed**, including a new second-return/concurrency case proving one fresh checkout, newest predecessor, all older archives retained, original grant unchanged, consumed trial claims/history unchanged, no trial parameter and completed-attempt duplicate denial. This rerun is limited to the changed recovery boundary and dependent reconciliation/portal guards; no unrelated or completed timing/CD4 tests were repeated. Actual corrected Checkout and 3DS/return acceptance remain pending the fix's exact Preview deployment. Current second subscriber is intentionally canceled pending the approved paid recovery; the original Business subscriber is untouched.
