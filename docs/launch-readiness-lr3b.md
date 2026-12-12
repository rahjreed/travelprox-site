# TPX LR3B — provider-backed acceptance

**Latest status — December 11, 2026:** partial acceptance. Read the dated continuation sections as superseding earlier pending states. Firebase registration/verification, reset and designated Google sign-in, trial activation, duplicate Gmail-alias trial denial, paid re-enrollment, native upgrades, cancellation reversal, signed webhook reconciliation and first publications have provider-backed evidence below. Full active-to-active workspace isolation, effective-date downgrade, genuine renewal failure/recovery and the 72-hour grace boundary remain open. The original subscriber is paid-active Business in the sandbox; the verified alias remains membership-pending. No production changes or live billing were performed.

December 9, 2026 (America/Indianapolis). **Partial acceptance; paid launch remains on hold.** Tester: Codex, using the connected Stripe sandbox, authenticated Vercel reads and the deployed Preview browser UI. Provider observations below were collected approximately 2026-12-10 01:05–01:18 UTC. No production deployment, live transaction, DNS change, paid infrastructure or application/policy change was made.

## Baseline and evidence scope

Repository: `rahjreed/travelprox-site`. Branch: `preview/multi-tenant-foundation`. Starting and inspected application SHA: `5b6f0a1bbc488eb7c2c78bb29a730c8d830163ea`. Initial worktree was clean. Fetch succeeded after granting Git filesystem access; local and remote histories were equal (`0 0`), with no completed unpushed work.

Reviewed [LR3A](launch-readiness-lr3a.md), [LR3 Phase 1](launch-readiness-lr3-phase1.md) and [LR2](launch-readiness-lr2.md), plus the existing Stripe phase reports and testing infrastructure. LR3A supersedes the older reports' provisional guidance on the four approved policies. Those policies were not rebuilt or changed. Completed CD4 fixtures remain closed.

Vercel confirmed project `prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn`, team `team_4DmeYQFJsRmDgmNg1LLsxfid`, the expected repository/branch and exact starting SHA. Deployment `dpl_5JPvcwsbPsHYQeZc6d6RbUpV9coq` was `READY`, `target: null` (Preview): [starting checkpoint Preview](https://travelprox-gj6l191tm-roger-reeds-projects.vercel.app). Browser observations used `https://preview.travelprox.com`; its alias was not independently rebound or changed.

## Batch 1 — Firebase

**Blocked for authenticated acceptance.** No designated disposable inbox or Google identity was supplied. The owner subsequently directed that a designated disposable Gmail identity will be provided separately and explicitly excluded founder/Super Admin accounts. No Firebase account was created, reset, linked or deleted. No existing subscriber was used as a fixture.

Actual deployed UI observations:

| Check | Actual result | Limit |
| --- | --- | --- |
| Registration entry | `/register/?plan=economy` rendered Economy — $19/month selected, email registration and Google controls | No registration submitted |
| Registration → sign-in | Clicking Sign in reached `/login/?plan=economy` | Navigation persistence only |
| Sign-in → recovery | Clicking Forgot password reached `/reset-password/?plan=economy`; return link retained the plan | No reset email requested |
| Provider configuration in source | Existing client targets `travel-pro-x-dev`, auth domain `travel-pro-x-dev.firebaseapp.com` | Source inspection does not verify provider authorized domains or OAuth configuration |

Registration, actual verification email delivery/link consumption, verified sign-in, password recovery completion, Google success/cancellation/account linking, workspace provisioning and idempotent onboarding remain **NOT EXECUTED**. Selected membership persistence through authenticated onboarding and checkout handoff remains **NOT VERIFIED**. Existing registration copy says enrollment is not open yet; this is an observed UI message, not evidence of the authenticated checkout gate's runtime state.

Required participation: supply the approved disposable Gmail/Google identity and inbox access or sign in manually. Password replacement requires the owner to enter and submit the new credential in the browser. Do not record credentials, verification/reset links or ID tokens. Confirm authorized Preview origin through the provider before completing Google acceptance.

## Batch 2 — Stripe sandbox

The owner authorized continuing independent checks without a new Firebase identity. All mutations below used **new disposable provider-only objects**, no TPX workspace binding, in Callista Digital sandbox `acct_1UeuTd8c4pFptBOL`, explicitly `livemode: false`. These establish provider compatibility; they do **not** establish TPX Checkout, entitlement reconciliation, trial-ledger enforcement, UI behavior or retained publication access. No Firebase verification, trial history or server binding was bypassed to manufacture app acceptance.

### Actual provider configuration reads

Stripe account discovery returned the expected Callista Digital sandbox in test mode. Active licensed monthly USD Prices matched the existing catalog:

| Plan | Monthly amount | Verified Price |
| --- | ---: | --- |
| Launch | $7 | `price_1Ui3g18c4pFptBOLnJ8ugGme` |
| Economy | $19 | `price_1Ui3gL8c4pFptBOLb8085wmI` |
| Business Class | $39 | `price_1Ui3gU8c4pFptBOLasUg28WF` |
| First Class | $59 | `price_1Ui3gh8c4pFptBOLmWItt8LL` |

Enabled test webhook `we_1Ui60Z8c4pFptBOLmwSsAPqG` targets `https://preview.travelprox.com/api/billing?webhook=1`, API version `2026-11-18.endive`. Its ten enabled events match the existing Phase 2 list, including Checkout completion, subscription changes, `invoice.paid` and `invoice.payment_failed`. Endpoint existence is not delivery acceptance.

Active test membership portal configuration `bpc_1Ui6N08c4pFptBOLawNmSw2J` permits price changes with `always_invoice`, schedules decreasing amounts at period end, continues trials, and supports period-end cancellation. Billing configuration `bpc_1Ui6Mz8c4pFptBOLz2VFXU9B` permits invoice history and payment-method updates. Both return to the existing Preview Account URL. These provider reads do not prove that the deployed environment selects these values or that a subscriber can complete the portal workflow. No settings or restricted-key permissions were changed.

### Actual independent provider mutations

Created test clock `clock_1Ukvwq8c4pFptBOLuQgpsABV` at `1796865304`, disposable customer `cus_VmUwzeJW6djkRX`, and Stripe's test-only `pm_card_visa` method (resolved to `pm_1Ukvx08c4pFptBOL2ODQIpx1`). No email, raw card data or real payment instrument was supplied. Automatic tax remained disabled, consistent with the existing sandbox setup.

| Check | Actual provider result | TPX acceptance status |
| --- | --- | --- |
| Seven-day trial | Economy subscription `sub_1UkvxA8c4pFptBOLNtWRCwQy` returned `trialing`; start `1796865304`, end `1797470104`, exactly 604,800 seconds | Provider trial verified; app activation pending |
| Scheduled cancellation reversal | Set `cancel_at_period_end: true`, then false; same subscription/customer, same trial start/end, still `trialing` | Provider reversal verified; TPX Account/portal flow pending |
| Trial upgrade | Changed original item `si_VmUxw5pZ9V5OBU` Economy → Business with no proration; trial end unchanged | Provider item update verified; TPX quote/operation/reconciliation pending |
| Trial downgrade | Changed same item Business → Economy with no proration; trial end unchanged | Immediate provider update only; scheduled TPX downgrade NOT verified |
| Paid re-enrollment without another trial | Canceled disposable trial without invoicing/proration. Created replacement `sub_1UkvyH8c4pFptBOLst5gQp7k` on same customer with no trial parameter; returned `active`, `trial_start: null`, `trial_end: null` | Provider paid replacement verified; TPX reservation/lineage/checkout pending |
| Actual sandbox payment | Replacement invoice `in_1UkvyH8c4pFptBOLbKUTWw1l` retrieved as `paid`, USD 1,900 cents, test mode, bound to replacement | Provider payment verified; no app membership claimed |
| Paid upgrade | Replacement Economy → Business with `always_invoice` and `error_if_incomplete`; active, Business Price, no trial. Invoice `in_1Ukvyf8c4pFptBOLMkIKSQBk` retrieved `paid`, USD 2,000 cents, `billing_reason: subscription_update` | Provider paid upgrade verified; TPX native upgrade pending |

Stripe generated event `evt_1UkvxC8c4pFptBOLvJ0ncNP8` for the initial subscription, and `invoice.paid` events `evt_1UkvyJ8c4pFptBOL9ZLUJxdW` (replacement) and `evt_1Ukvyi8c4pFptBOLLOW4SRIm` (upgrade). All were test mode and reported `pending_webhooks: 0`. This is provider event evidence only: endpoint-specific HTTP delivery logs, signed handler acceptance and a workspace reconciliation receipt were not captured. **Verified TPX webhook delivery remains open.** Provider-only metadata intentionally contains no TPX subscriber/workspace binding.

### Exact outstanding blockers

| Requested acceptance | Blocker / next evidence required |
| --- | --- |
| Duplicate trial prevention | Needs disposable authenticated TPX identities and actual Checkout/payment fingerprint reconciliation against the durable trial ledger. Stripe alone does not enforce TPX's policy. Do not reset trial claims/history. |
| TPX paid re-enrollment and plan changes | Needs the disposable original workspace, server-owned Checkout/native operations and reconciled entitlement, not direct provider mutations. |
| Three-day renewal grace and failed payment recovery | No clock-advance operation was exposed by connected Stripe operation discovery; it returned clock creation only. Payment-method attachment was likewise not exposed, and schedule creation search returned read/update operations only. Need sandbox Dashboard/operator access (or an approved API connection exposing these operations) to drive a paid preceding period, genuinely failed renewal, safe decline method and recovery. No denied provider permission is claimed: the required operations were unavailable in discovery. |
| Exact 72-hour TPX expiry | Existing application uses server wall time. A future Stripe clock alone cannot prove TPX wall-time expiry. Observe/reconcile actual timestamps at the boundary or agree on a separate provider-bound timing procedure without changing membership policy. |
| Verified webhook delivery | Need endpoint-specific delivery status plus application receipt/reconciliation for a bound disposable subscriber. Global pending count alone is insufficient. |
| Content/link preservation and first website + independent funnel | Needs verified activation in the disposable Firebase workspace, baseline record/publication identifiers, owner/isolation checks and existing publishing flows. No publication or lead was created in this run. |

Manual participation remains necessary for the designated Gmail/Google account, password replacement, and sandbox Dashboard actions not exposed by the connector. Neither founder nor existing Economy subscriber records are suitable substitutes.

### Cleanup and retained evidence

Both disposable subscriptions were canceled through Stripe with `invoice_now: false`, `prorate: false`; provider responses confirmed `status: canceled`. No future automatic subscription charge remains on these two objects. Customer, test Visa method, paid test invoices and event history remain as evidence. The clock remains frozen at its original time and reports `deletes_after: 1799457304`. Clock/customer deletion was not exposed by the connector; no deletion is claimed. The owner may remove the exact named disposable clock/customer in the sandbox Dashboard after retaining evidence. Existing subscribers, portal settings, webhook settings, catalog and CD4 resources were not changed.

## Simulated tests and validation

No isolated billing/auth regressions were rerun: LR3A already records 458 passing tests, build and built-output checks, and those do not close provider-backed acceptance. `npm run test:preview` was not run because it combines diagnostic writes and temporary Firebase identities rather than the requested approved-inbox acceptance. No new fixtures or framework were added. This checkpoint changes documentation only; validation is report/diff review and verification of the cited actual provider responses.

## Checkpoint and deployment handoff

This report is a partial evidence checkpoint, not completion of LR3B acceptance or approval to launch. Before pushing, fetch/compare again and preserve newer remote work. Verify the report commit on `origin/preview/multi-tenant-foundation` and its exact Git-based Preview deployment; report that full SHA and deployment status in the completion message. The starting application deployment above is verified; it must not be represented as deployment of this later report commit.

## Resumed subscriber acceptance — verified activation and publications

Resumed from `55af730c59b3fd4cb86b2ccafe740ea6541cf55c`, clean worktree and fetched remote equal. This report's first checkpoint was verified remotely and on READY Preview deployment `dpl_FGBgjetTAZi2F6x6hDDgE4BgkPhX`, alias `preview.travelprox.com`. The owner designated a Gmail test subscriber and manually completed email registration/verification and the final Stripe test-trial confirmation. No founder/Super Admin identity was used. The subscriber's display name matches the owner, but Account and the dashboard explicitly showed the designated test email; Stripe checkout email matched it.

Observed on the actual Preview around 2026-12-10 02:00–02:15 UTC:

- Account checkpoint showed **Email verified**, **Your private workspace is ready**, and pending billing before checkout. Economy survived registration → verification → Account → embedded Stripe Checkout. Email receipt/link completion was reported by the owner; the unverified checkpoint, resend and duplicate-click behavior were not observed. Do not mark those subchecks passed from this evidence.
- Embedded Stripe UI showed **TEST MODE**, Economy, seven days free, then $19/month; its WebMCP summary independently returned `livemode: false`, USD and zero due today. Only the standard Stripe test Visa was entered, with optional Link information saving disabled. The owner clicked Start trial.
- Completed Checkout `cs_test_a0anJbkdNNDxjFEqKKKPInNHF3E7lPYhDJhHcpN3FX8s80WDXHHI4Tbal9` was retrieved from the sandbox as `complete`, subscription mode and `livemode: false`, bound to customer `cus_VmVj7hUZ7609Ag`, Firebase UID `jPSAxvQv2KYZVmf4IMHGbtgXf7f2`, attempt `360a3834-780e-4ccf-8d5b-4d9b9a1a0a8a` and workspace `individual-96091922120ceed2bc688a31852c263e2fa8ffa2559983c7d53bcf20f470375a`.
- Bound subscription `sub_1UkwlB8c4pFptBOLXOvWlqRt` was retrieved `trialing`, test mode, Economy Price, with matching workspace/attempt metadata. Trial start `1796868424`, trial end `1797473224`: exactly **604,800 seconds**.
- TPX displayed its securely confirmed Economy trial welcome, ending December 16. Begin My Marketing Itinerary opened the real dashboard with the designated subscriber email, **ECONOMY · ACTIVE**, and a fresh 0/7 itinerary. Account showed the verified email, Economy trial and matching next billing/access dates.
- Authenticated Vercel runtime logs for the exact deployment and Preview branch recorded signed webhook processing with outcome `active`: `evt_1UkwlC8c4pFptBOLn3QAoQMw` at 02:07:11.311 UTC, `evt_1UkwlC8c4pFptBOLZwmvz0sl` at 02:07:27.224 UTC and `evt_1UkwlC8c4pFptBOLEDFHKsoD` at 02:07:28.881 UTC. These are application handler outcomes after raw-body signature verification and reconciliation, in addition to provider object evidence; unlike the earlier global pending counts, they establish actual TPX webhook processing for this activation.

### First website and independent funnel

Used existing deployed editors and supported publishing controls in the new subscriber workspace. No diagnostic/CD4 fixtures were reopened. Created synthetic test content with no service offer or personal contact details.

1. Saved and published **TPX LR3B Acceptance — Test Website**. The public page rendered the saved tagline and synthetic description at `https://preview.travelprox.com/p/?id=individual-96091922120ceed2bc688a31852c263e2fa8ffa2559983c7d53bcf20f470375a_site`.
2. Reviewed and enabled My Funnels using the new primary website. The library retained that exact primary publication URL and reported 1/2 publishing slots. Created independent funnel `e456e750-5bb6-4ceb-bda5-cf18e64b1a26`, name **LR3B Independent Acceptance**, path `/lr3b-acceptance`.
3. Saved its separate website **LR3B Independent Funnel — Test**, distinctive tagline/description, and **LR3B Independent Test Quiz**, using the existing three-question default template. Saved and connected the quiz, then published the complete website/quiz/results/CTA together. The real library reported **2/2 publishing slots**, with both publications marked Published.
4. The independent public page rendered its distinct saved content at `https://preview.travelprox.com/p/?id=individual-96091922120ceed2bc688a31852c263e2fa8ffa2559983c7d53bcf20f470375a_f_e456e750-5bb6-4ceb-bda5-cf18e64b1a26_site`.

This closes the first eligible website/independent-funnel publishing gate after confirmed sandbox activation. Quiz completion/lead consent and cross-workspace denial are not established merely by rendering the public website. Both publications and their saved content remain as the baseline for membership-transition preservation checks. The subscriber trial remains active; do not apply the earlier provider-only cleanup statements to this bound subscriber.

Outstanding: sign-out/sign-in, password recovery, Google authentication, same-workspace onboarding replay, duplicate enrollment attempts, native membership/cancellation/re-enrollment flows and preservation across those transitions, and genuine failed-renewal/grace/recovery timing. Existing provider-only results above remain valid and are not being repeated as isolated regressions.

### Native trial upgrade, scheduled downgrade and cancellation defect

The activation/publication checkpoint `c3d60c44369b7703a10797d7ebc4dddf5e408cbd` was verified on the designated remote and READY Preview deployment `dpl_AXrogfiqjwNmg17wpBtFcvqEQc8a` (`target: null`).

- Actual TPX native Economy → Business quote showed $0 due, $39/month after the existing December 16 trial end, and limits 2 → 5. Confirming the quote produced the verified Business celebration and Account state. Stripe still showed the same customer/subscription and original trial start/end, with the Business Price. No new trial or customer was created.
- Actual native Business → Economy quote showed December 16 effectiveness, zero due/proration, $19/month and retained content. Confirming created provider schedule `sub_sched_1Ukwsx8c4pFptBOLgac4IYnV`: current Business phase ends at `1797473224` with the original trial end, then quantity-one Economy phase begins at that exact timestamp. TPX Account displayed Business active and the scheduled Economy downgrade. The future phase has not yet taken effect; do not claim effective-date serving acceptance.
- Independent public quiz progressed through all three questions and accepted synthetic lead `lr3b-acceptance@example.invalid` with quiz contact permission true and optional marketing consent false. It returned the expected Relaxation seeker result and contact-permission confirmation. The original primary website was reloaded after upgrade/scheduling and rendered the same URL and saved content.
- **Observed defect:** native cancellation quote while a downgrade schedule exists returned a generic retry message. Preview runtime log at 02:15:55.624 UTC recorded an upstream failure. A matching real sandbox invoice-preview request reproduced Stripe's exact rejection: the subscription is managed by its schedule and updating cancellation behavior is not allowed. No cancellation mutation was submitted by this failed quote.
- **Narrow correction:** for a scheduled subscription's cancellation quote, preview an equivalent schedule ending at the current period/trial boundary with no proration, using the current Price. Verify schedule customer/subscription/test-mode bindings again. Do not mutate/release the real schedule before confirmation; existing confirmed cancellation still releases the old schedule and cancels at period end. A provider-only preview of this request returned the expected no-upcoming-invoices result instead of the schedule-ownership rejection. No membership policy changed.
- Targeted validation justified by this code change: `node --test tests/billing-native.test.js` **74 passed**, including reproduction of Stripe's schedule-owned cancellation rejection, non-mutating previews, exact trial boundary and foreign-schedule denial. These are simulated regressions, separate from the provider/UI evidence. Deployed correction and the subscriber cancellation/reversal remain to be accepted after the code checkpoint.

### Deployed cancellation fix acceptance and preservation

Code checkpoint `14b595a20da2ba91ffb2018209891a376bc02bd3` was verified remotely and on READY Preview deployment `dpl_Dp4EgmnYz7NqXZJrhZSqSxQRu619`, alias `preview.travelprox.com`, `target: null`.

- Repeated only the previously failing cancellation path against the corrected deployment. The quote now showed Business → cancel at period end, December 16, no charge/credit/proration, no renewals, and explicit replacement of the scheduled change. Confirming succeeded: Account displayed cancellation scheduled, access through the original trial end, and the supported renewal action. No live billing was involved.
- **Scheduled cancellation reversal passed end to end:** Review renewal in secure billing opened the bound customer's real Stripe sandbox portal. Its subscription details offered Reactivate plan. Confirming returned the same subscription to Trialing. Returning to TPX Account showed Business trial, the original next-billing/access date, and no scheduled cancellation. Provider read confirmed `cancel_at_period_end: false`, `schedule: null`, original trial start/end and Business Price. Signed webhook `evt_1Ukwyl8c4pFptBOLqrwE2RX7` reconciled `active` on this exact Preview at 02:21:11.859 UTC. Portal date labels used December 17 while TPX used December 16; the authoritative epoch `1797473224` is unchanged (UTC versus local date).
- **Enrollment replay:** reopening `/auth/account/?plan=economy` after activation returned directly to the Business dashboard without a second welcome or checkout. Stripe's customer-filtered subscription list returned exactly one subscription, `has_more: false`. This verifies the active subscriber's enrollment replay, not a distinct-account/email-alias/payment-fingerprint collision attempt.
- **Lead preservation baseline:** the authenticated subscriber Lead Studio showed one synthetic lead, zero marketing-consented leads, correct `/lr3b-acceptance` attribution, all three saved answers and marketing consent No. Added a distinctive private retention note. The primary public URL and independent public URL both continued to render their original saved content after upgrade, schedule and cancellation operations. No other subscriber data was accessed.

Next, the designated subscriber's original trial is being canceled immediately in the sandbox with no invoice or proration to exercise actual TPX paid re-enrollment; this is separate from the completed reversal check. Preserve this account's trial ledger and workspace throughout. Genuine failed renewal/grace timing and manual authentication checks remain open.

Immediate sandbox cancellation of `sub_1UkwlB8c4pFptBOLXOvWlqRt` was performed with `invoice_now: false`, `prorate: false`; Stripe confirmed canceled/test mode on the same customer. TPX Account then showed Cancelled and the supported Paid re-enrollment link. Reloading **both original public URLs** returned “This website is not currently available,” confirming access stopped without unpublishing or deleting the saved records. Paid re-enrollment opened the original verified workspace and explicitly offered current pricing with payment due now and **no additional free trial**. Selected Economy at $19/month and opened the existing secure hosted checkout action. Completion/payment and restoration of the retained URLs are pending; do not claim paid re-enrollment acceptance yet.

### Paid re-enrollment and retained publication restoration — passed

The owner completed the hosted sandbox checkout, then returned control. Evidence checkpoint `a40212b4039903658be2bf1b9dedf29a2b44d61a` was verified remotely and on READY Preview deployment `dpl_AwrNCkRFMoP8gwZn1yeuAoHV4ah2`, `target: null`, alias `preview.travelprox.com`.

- Hosted Checkout WebMCP returned `livemode: false`, USD **1,900 cents due today**, quantity-one Economy. The hosted product description still included “after a 7-day trial” from the shared sandbox catalog, contradicting the paid re-enrollment context. This is a remaining checkout-copy defect; it did not issue a second trial. No catalog settings were changed in this check.
- Retrieved completed Checkout `cs_test_a0b3gx1ErvBGOtYgWWOoadTKH8P3vavZscHMTxSCQwuF5Rz6EFLAr0SG5k`: `payment_status: paid`, `amount_total: 1900`, test mode, same customer `cus_VmVj7hUZ7609Ag`, same workspace, new attempt `1962aa2e-cdce-4e68-a701-73354386f3b8`.
- Replacement subscription `sub_1Ukx4Y8c4pFptBOLhLHNDNyf` is **active**, test mode, same customer/workspace, `trial_start: null`, `trial_end: null`. Invoice `in_1Ukx4W8c4pFptBOLYGbfJISs` was retrieved **paid**, USD **1,900 cents**, bound to that exact customer/replacement subscription. This is actual TPX paid re-enrollment with no second trial, not the earlier provider-only replacement experiment.
- Signed webhook `evt_1Ukx4a8c4pFptBOL1bRd6tPJ` reconciled `active` on the exact Preview deployment at **2026-12-10 02:27:11.938 UTC**. TPX Account showed **Economy · Paid active**, no trial, and next billing/access through January 9, 2027 (local date).
- Reopened both exact original public URLs after activation. Both rendered their distinct original saved names, taglines and synthetic descriptions again; no republishing or content recreation was performed. Lead Studio retained exactly one synthetic lead, all quiz answers, original `/lr3b-acceptance` attribution, marketing consent No and the distinctive saved private retention note.
- Reopened `/auth/account/?plan=economy` after paid activation: returned directly to the same Economy dashboard, with the existing **100 XP**, and no fresh welcome/checkout. Same-workspace retention and paid enrollment replay passed. Cross-identity trial collisions remain a separate unexecuted check.

No existing subscriber, founder account, CD4 resource or production object was changed. This designated subscriber now has a real **sandbox paid** membership; the old trial is canceled and the replacement remains active for authentication/preservation acceptance. Password recovery, Google authentication, cross-identity duplicate-trial acceptance, genuine failed renewal and the 72-hour grace boundary are still open. No completed local regressions were rerun for this documentation checkpoint.

### December 10 continuation — recovery request and sandbox copy correction

Paid re-enrollment evidence commit `ec1084cf533a7b34bae50b07198e1c9db3348c1d` is verified on the designated remote branch and READY Preview deployment `dpl_Axn2AFjyRu7ZjNDLYsqUio72ou7k`, `target: null`. Its first push encountered GitHub's server-side `fatal error in commit_refs_rules`; a fresh fetch confirmed no newer remote work and one ordinary retry succeeded. No force push was used.

- Observed signed-out Preview login after the prior supported sign-out. Opened Forgot password for the designated subscriber and submitted **one actual Firebase reset-email request**. The deployed UI returned “If an eligible account exists, a password reset email has been requested.” This confirms request acceptance only. Inbox receipt, link use, password replacement, old-password rejection, new-password sign-in and subsequent Google sign-in still require the owner's manual participation; no password/link was retrieved or recorded.
- Corrected the **observed Economy sandbox catalog copy defect** on `travelprox_economy_monthly_test_v1` in Callista Digital sandbox. Before: “Economy individual membership, USD 19/month after a 7-day trial. Sandbox only.” After: “Economy individual membership, USD 19/month. Trial eligibility and payment due are confirmed at checkout. Sandbox only.” This removes the unconditional trial promise from the shared product description; TPX's verified trial/paid re-enrollment behavior is unchanged.
- Verified the exact product was `livemode: false`, TPX Economy metadata and the original $19 Price before changing it. Independent provider readback confirmed that only `description` and provider `updated` changed. Product ID/name, default Price, metadata and active state were preserved. No other catalog product, subscription, invoice, tax setting or live object was changed. This is provider readback validation; a new subscriber/Checkout was not created merely to repeat the completed payment test.

LR3B remains partial: manual Firebase recovery/Google checks, distinct-identity trial prevention, cross-workspace denial, paid native upgrade/failure paths, effective-date downgrade, and genuine renewal/grace/recovery acceptance are not closed by the completed trial, cancellation/reversal and paid re-enrollment evidence. The current designated subscriber remains paid-active in the sandbox with retained publications and lead; preserve its ledger and billing lineage. Clock advancement and payment-method-attachment discovery limitations recorded above remain unresolved, and future clock movement alone cannot prove the server's wall-time grace expiry.

### Password recovery result and Google account-selection correction

The owner reported completing the actual reset link, confirming the old password fails and the new password signs in. These are **owner-observed provider-backed results**, following the directly observed Firebase reset request; Codex did not receive or enter either password. On return, the in-app browser still had no authenticated subscriber session: direct Account navigation returned to sign-in. Therefore subsequent in-app membership retention after the new-password login remains to be observed, rather than inferred from the owner's login in another browser/session.

Clicking Google sign-in unexpectedly reused a cached **founder** Google session, without an account chooser. The returned dashboard exposed the mismatched identity and lifetime/Super Admin label. Codex immediately used Sign out and observed the login page again. No founder billing, content, lead, administrative or membership action was taken, and that identity was not used as a test fixture or counted as subscriber Google acceptance. This was an unintended authentication result, not successful designated-account acceptance.

Corrected the existing Google provider construction to request `prompt: select_account` before the existing popup sign-in. This makes the identity choice explicit without changing account linking, membership rules or Firebase configuration. Validation: `node --check public/auth/portal.js` passed; `npm run build` passed after retrying Vite outside its filesystem sandbox (the initial attempt was denied reading the config's parent directory). The existing recorder chunk warning remains. No full regression rerun or new mirrored implementation test was added for this one-line provider option. Deployed account-chooser behavior, designated Gmail Google login and popup-cancellation feedback remain pending provider/UI acceptance.

### Google authentication — designated subscriber passed

Code checkpoint `c96b5237e2741b0dc22cd51b3065dca4cd90c818` was verified remotely and on READY Preview deployment `dpl_1yShpK31HWECm79XCwh6n9i2Butj`, `target: null`, with `preview.travelprox.com` assigned.

- On that deployment, Google opened a real **Choose an account** page with `prompt=select_account`. Closing the popup returned TPX's “Google sign-in was closed. Try again.” message and restored the sign-in controls. No account was authenticated by this cancellation check.
- Reopened Google, selected Use another account, and entered only the designated Gmail identifier. The owner manually completed Google password/authorization. On return, Codex directly observed **alarmguyindy@gmail.com**, **Economy active**, the existing **100 XP**, and the original itinerary on TPX. Account showed Paid active, verified email, and the original next billing/access date. No fresh checkout or welcome was presented. No manual account merge was performed.
- Subsequently, the authenticated library showed the exact existing primary and independent funnel publication IDs under the original workspace. This closes designated-account Google success, popup cancellation and observable same-email workspace continuity. Password reset and old/new-password checks remain owner-observed as distinguished above; used/expired reset-link rejection was not executed.

### Paid native upgrade failure and recovery — passed

Executed December 10 local / December 11 UTC on the designated subscriber's existing sandbox subscription `sub_1Ukx4Y8c4pFptBOLhLHNDNyf`. This is a **subscription-update payment test, not a renewal or grace-period test**.

1. Through TPX Manage payment method, used Stripe's documented attach-success/charge-decline test Visa ending **0341**. The actual SetupIntent flow returned **Payment method successfully updated** and the masked default. No charge was created by setup; the previous methods remained attached. [Stripe testing reference](https://docs.stripe.com/testing).
2. Native Economy → Business quote displayed $37.63 prorated charges, $18.33 credit and **$19.30 due now**. Confirming with the decline method generated real invoice `in_1UlLcA8c4pFptBOL8aLrN287`: open, attempted, attempt count 1, zero paid and 1,930 cents remaining, `billing_reason: subscription_update`, bound to the original customer/subscription. Stripe retained the Economy Price and a pending Business update. TPX retained **Economy paid-active** and explicitly denied higher limits until payment verification.
3. Used TPX's Complete secure payment link to the real sandbox hosted invoice. Its WebMCP invoice summary confirmed `livemode: false`, USD 1,930 cents. Paid with the successful test Visa ending **4242**, optional Link saving disabled. Hosted invoice displayed **Invoice paid**, the same invoice number and masked successful method. Provider retrieval confirmed **paid**, 1,930 cents paid, zero remaining. No out-of-band paid marker, fake event or database grant was used.
4. Stripe applied Business on the **same subscription/customer**, `pending_update: null`, `trial_end: null`. TPX refresh showed the securely verified Business upgrade celebration and **Business Class · Paid active**. Signed webhook logs on the exact deployment showed payment-pending outcomes for `evt_1UlLcD8c4pFptBOLzM9oCnDZ` (04:39:31.856 UTC) and `evt_1UlLcC8c4pFptBOLHHZeCi4i` (04:39:46.496 UTC), then **active** for `evt_1UlLf08c4pFptBOLq9OeLCnn` (04:42:26.599 UTC).
5. Restored a successful renewal default through the actual TPX SetupIntent flow. Both UI and provider readback verified Visa **4242**, test method `pm_1UlLhX8c4pFptBOLCHAsZXaf`, attached to original customer `cus_VmVj7hUZ7609Ag` and selected on the active subscription. The intentionally declining method is **not** the renewal default. No payment method was deleted.
6. Authenticated library retained the original two published funnels, original paths and exact publication IDs, reporting **2/5 slots** after paid upgrade. Current state is paid-active Business, no pending update, no trial and successful test renewal default. No completed local regression suite was repeated for these provider/UI checks.

The owner approved `alarmguyindy+lr3b@gmail.com` as a second disposable Preview identity for cross-account duplicate-trial and workspace-isolation acceptance. Registration/authentication/verification of that alias is the next manual handoff. No alias account or second trial has yet been created in this checkpoint. Genuine failed-renewal/grace timing and effective-date downgrade remain open; the successful recovery of a paid upgrade invoice must not be relabeled as renewal recovery.

### Verified alias — duplicate trial denied; isolation evidence bounded

The owner created and verified the approved TPX Preview alias, then returned control at its account checkpoint. Continued on Preview from checkpoint `cf79a3451fa90dc0d4dff1464786652c441267c5` (previously verified remote and READY Preview deployment `dpl_4D5H2vnDBNwj3nvtwkpquGtW78yV`). No new Gmail mailbox is required: this is a separate TPX identity using the approved Gmail plus address.

Actual deployed UI observations, December 11:

- The checkpoint welcomed **LR3B Alias Isolation**, showed **Email verified**, a private workspace ready and awaiting billing, and retained **Economy, $19/month**. Account independently displayed the exact approved alias, its distinct profile name and **Membership pending**. It did not inherit the original subscriber's paid Business membership or profile.
- Clicked **Continue secure checkout** once. TPX returned: “A free trial has already been used or reserved for this customer. Use your existing account or contact support for paid enrollment.” No Stripe checkout iframe opened, and the controls were restored.
- Tried the supported hosted-checkout alternative once to check that it could not bypass the same gate. It returned the same denial without opening hosted Checkout. This closes actual cross-identity **Gmail-alias trial prevention for both checkout paths**. No second trial was issued. Different-email/payment-fingerprint collision acceptance is not established by this email-identity collision.
- Source inspection explains the observed result: `server/billing-trials.js` canonicalizes Gmail plus addresses; `server/billing.js` rejects an ineligible trial claim in its transaction before creating a Stripe customer/session. This is source corroboration, not a direct Firestore ledger read or a claim that an alias customer search proved absence.
- With the alias session, requested the original independent funnel's private website preview and editor using its existing funnel ID `e456e750-5bb6-4ceb-bda5-cf18e64b1a26`, and the private Lead Studio route. Each redirected to the alias's pending account checkpoint; none displayed the original saved content or synthetic lead. No original record was edited or deleted.
- **Isolation limit:** these denials occur at the pending-membership gate. They verify that this inactive alias cannot reach those private pages, but do not establish object-level access denial between two eligible, active workspaces. The existing original public publication URLs are intentionally public and are not an isolation test. Full active-to-active acceptance requires a separately eligible active disposable workspace; this alias's trial denial must not be bypassed by resetting trial claims or granting fabricated billing evidence.
- A fresh, customer-filtered sandbox subscription read returned exactly the original subscriber's two known subscriptions (`has_more: false`): canceled trial `sub_1UkwlB8c4pFptBOLXOvWlqRt` and active paid replacement `sub_1Ukx4Y8c4pFptBOLhLHNDNyf`. The replacement remains Business, `livemode: false`, no trial, no pending update and successful default `pm_1UlLhX8c4pFptBOLCHAsZXaf`. No original subscriber billing mutation was made in these alias checks.

This checkpoint changes documentation only. Validation is review of the actual browser/provider evidence and `git diff --check`; completed regression suites and CD4 fixtures were not rerun. Both approved identities, the original publications/lead and all billing history are preserved.

### Remaining acceptance and exact next requirements

| Open check | Required evidence / blocker |
| --- | --- |
| Active-to-active workspace isolation | Alias is verified but trial-ineligible and membership-pending. Need a separately eligible active disposable workspace through supported enrollment, then foreign-object access attempts; current membership-gate denials are insufficient. |
| Failed renewal, three-day grace and recovery | The successful failed-upgrade recovery above is not a renewal. Need sandbox operator/API capabilities to drive an actual paid-period renewal failure and recover its renewal invoice. Clock advancement was unavailable in connected operation discovery. Payment-method setup is now proven through the deployed UI, superseding the earlier attachment limitation. |
| Exact 72-hour access expiry | TPX uses server wall time; moving a Stripe test clock alone cannot prove this boundary. Requires actual timed provider evidence and server reconciliation at the boundary, or an agreed provider-bound timing procedure preserving the approved policy. |
| Effective-date downgrade | The real schedule and its exact phase boundary were verified, but its future phase was not observed taking effect. Requires controlled provider time/eligible fixture or observing its actual effective date. |
| Supplemental Firebase cases | Used/expired reset-link rejection and unverified/resend/duplicate-click states were not executed. Password replacement and old/new-password outcomes remain explicitly owner-observed. |

LR3B is not fully accepted. No further isolated regressions would resolve these provider/time/eligible-fixture gaps. No production deployment, live billing, DNS changes, paid infrastructure, trial-ledger reset or unrelated feature work is authorized or performed.

### Stripe Dashboard simulation suitability — inspected, not advanced

December 11, 2026: the owner opened Callista Digital sandbox and authorized inspection of whether **Run simulation** could safely finish renewal/downgrade acceptance before January. Dashboard context was the expected `acct_1UeuTd8c4pFptBOL`, Sandbox/Test. Opened the exact approved subscription `sub_1Ukx4Y8c4pFptBOLhLHNDNyf` using Dashboard search.

- **Actual availability:** Run simulation was enabled. Opening it displayed a future-date/time picker, UTC, hour/day/week/month shortcuts, an Advance time confirmation, and a maximum advance of February 11, 2027 at approximately 05:35 UTC. Thus Dashboard time advancement is available even though the connected API discovery previously did not expose it.
- Clicked **Cancel** without selecting a future date or clicking Advance time. An independent provider read afterwards confirmed `test_clock: null`, active Business, `schedule: null`, no trial/pending update, the existing successful 4242 default and unchanged current-period epochs `1796869624` → `1799548024`. Opening/canceling the dialog did not bind or advance a test clock. No billing mutation, payment attempt or new fixture was performed.
- **Why it cannot safely close these TPX checks on this existing subscription:** a simulated January failed renewal would be future-dated relative to TPX's server wall time. `renewalGraceEvidence` explicitly rejects a first failure timestamp greater than server `now`. Advancing Stripe another 72 hours still does not advance TPX's clock. A successful simulated January renewal would extend the monthly period into February, beyond `subscriptionAccess`'s maximum of server `now + 40 days`, so reconciliation could deny access despite Stripe's active state. A downgrade at that same future boundary would face this access-window limitation too. These are source-based compatibility findings; no failed simulation or entitlement revocation was induced to prove them.
- **Decision:** retain the original subscriber's billing lineage/content and do not advance it. Dashboard simulation availability resolves the operator-access question, but does not close provider-backed TPX renewal, grace or effective-date downgrade acceptance. Finishing early requires a separately designed provider-bound timing fixture/procedure (for example, historical simulated periods aligned to real server time with genuine paid-period evidence), or a strictly Preview-only clock-aware acceptance environment. Neither is implemented or claimed accepted here; existing policy and live/server time were not changed. The natural billing-boundary and real 72-hour observation route remains available.

Documentation-only checkpoint: evidence/diff review; no completed tests or CD4 fixtures rerun. Previous verified remote checkpoint was `77c76214e357887815bb60307cdd4f63e0de8f81`, READY Preview `dpl_KzRGC15jCeNja2S1FQashriXfHJz`, target null, `preview.travelprox.com` assigned.

### Isolated timing fixture — implementation checkpoint

The owner authorized a separate Preview-only provider-backed timing fixture on December 11. Implemented [the scoped fixture and operator procedure](lr3b-timing-fixture.md). It creates only new, distinctly marked sandbox clock/customer/subscription objects and confines durable state to `_lr3bTiming/provider-v1`. No Firebase user/workspace/grant, existing subscriber, trial claim, public content or CD4 fixture is modified. Expiring, branch-specific sensitive fixture credentials are separate from the expired backend-health diagnostic; existing health/domain flags were not reopened.

Extracted the existing grace access expression and two-phase downgrade schedule writer into shared helpers without changing their rules. The fixture uses those helpers and the existing provider evidence and serving entitlement functions at explicit fixture timestamps; global/server subscriber time remains unchanged. Controlled-time results must not be represented as 72 elapsed real hours, subscriber browser time travel, active-to-active tenant isolation or another content-preservation test.

Simulated validation: `node --test tests/billing-timing.test.js tests/billing-grace.test.js tests/billing-native.test.js` **85 passed**. This rerun was justified by the new fixture/security surface and the shared-helper extraction. Actual provider execution remains pending this implementation checkpoint's exact Preview deployment. Build/diff verification and provider outcomes follow below; no policy was rebuilt.

The implementation checkpoint `a26572a104decf19b2037df786eb1f75526f032b` was pushed and verified remotely. Local build passed (existing recorder chunk warning only) after retrying Vite outside the filesystem sandbox. Its Preview deployment `dpl_4ndKjYSiRGyoDGnQKsvs6ATsmaEg` failed with `exceeded_serverless_functions_per_deployment` under the existing Hobby limit. No paid infrastructure was added. Consolidated the fixture into the existing billing function at `/api/billing?timing=lr3b`, preserving its separate authorization and avoiding another serverless function; provider execution waits for the corrected deployment.

### Isolated timing fixture — deployed, exact provider permission blocker

Corrected checkpoint `c162d87b92b613011266b1ca3ee2161297f23854` was pushed and verified remotely and on READY Preview `dpl_8Bf7eYkwtYEF4b2mq7Yrz2SgoCbR`, target null, `preview.travelprox.com` assigned. The targeted suite now has **86 passing tests**, including real handler routing checks that the fixture fails before subscriber identity/database access, is unavailable in production/after expiry, rejects GET and preserves normal billing authentication. Missing and forged credentials were also submitted to the actual deployed route and both returned **401 timing-credential-required**.

Made one authorized `initialize` request against this exact deployment. It returned **503 timing-stripe-permission-required**. Stripe Workbench independently identified request `req_avg8TC9b1JYCUW`: **POST `/v1/test_helpers/test_clocks` → 403 `more_permissions_required`**, `livemode: false`. Its response explicitly requires **Test Clocks Write (`billing_clock_write`)** on the existing restricted key **Travel Pro X Preview Billing**, key identifier `mk_1Ui5IW8c4pFptBOLfEiK1vgH`. No key secret was revealed. This is an actual provider rejection, superseding the earlier discovery-only access limitation.

The rejected request used durable isolated fixture run `7a3d6c25-0449-41cb-9b1a-9445a5025895`, frozen start `1793944876`, and the run-specific idempotency key. It failed at clock creation, before any customer, subscription or payment creation. The isolated state reservation is retained for safe resumption; no existing subscriber object was mutated. Renewal/grace/downgrade acceptance is **not passed** from this failed initialization or from the 86 simulated tests.

Read-only review of the key's permission summary showed Invoices and Payment Methods are currently **Read**, and Charges/Events/Test Clocks are not listed among its granted permissions. In addition to the confirmed clock-write denial, the fixture's remaining API calls require **Payment Methods Write** (attach its documented decline method), **Invoices Write** (actual failed retry/recovery payment), **Charges Read** and **Events Read** (risk checks and canonical failure timestamp). These are anticipated requirements from the code/current permission summary; they were not falsely reported as additional runtime failures. Existing other permissions should be preserved. No permission was changed or saved, no unrestricted key substituted, and the denied operation was not retried through a stronger credential.

Opened the exact sandbox key review page for the owner. Saving expanded key access requires action-time confirmation under the browser's security-sensitive-access rule; it is not an AGENTS.md or skill-imposed deployment approval. After that explicit permission change, resume the same fixture initialization once; do not repeat completed regressions. The dedicated fixture authorization is branch-specific and expires `2026-12-13T05:00:00Z`; it does not reopen backend-health or CD4 diagnostics. Renewal/grace/downgrade provider execution remains blocked by the named restricted-key capabilities.

### December 12 resumption — saved permissions and aged reservation review

The owner's initial report of saved permissions was followed by one resumed initialize request, which still failed before clock creation. Workbench request `req_M0Hqeydh1Bps8D` confirmed the same exact 403/Test Clocks Write denial on the same key. Read-only review still showed the original ten permissions. Prepared the five previously requested changes; the final review showed **Updated: Charges and Refunds Read, Events Read, Invoices Write, Payment Methods Write, Test Clocks Write**, with all other permissions unchanged. After the owner explicitly answered **Save these exact changes**, clicked Save and directly observed **API key saved**. No full key was revealed or substituted.

The reserved fixture is now older than its 20-hour initialization safety limit. Added a narrow `review-initialization` operation for an empty reservation only: inspect the complete clock listing, recover one exact named/test-mode/unchanged-time clock if present, otherwise safely reopen the bounded initialization window while retaining the same run UUID and original-time audit receipt. Existing customers/subscriptions/clock bindings cannot be reset. Truncated or conflicting listings fail closed. Targeted validation of this change: **9 fixture tests passed**, including recovered lost response, age guard, live/conflicting clock and incomplete-list refusal. Completed native/grace regressions were not repeated for this fixture-only recovery change. Provider results follow after deploying this checkpoint.
