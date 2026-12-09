# TPX LR3 Phase 1 — provisional validation and acceptance handoff

December 9, 2026. **Hold paid launch. Preview only.** No business policy, application behavior, production configuration, live billing or DNS changes are included.

## LR2 provenance and push check

The requested starting commit `5e721b0` is unavailable in this checkout after `git fetch origin`. Local and fetched `origin/preview/multi-tenant-foundation` both point to `befa0eb182b83102ee2d154d1b5c4cafac51018b`, with a clean worktree before this document. A direct fetch of the abbreviated commit returned `couldn't find remote ref 5e721b0`; that alone does not prove a full SHA cannot be retrieved. There is no LR2 report in the tracked documentation or another registered worktree. **LR2 has not been reviewed, verified or pushed.** Supply its full SHA/reachable ref or originating checkout and report before closing this gate. Do not recreate its changes from assumptions.

Fetch again when LR2 becomes available, inspect its report and diff, and establish ancestry with the current remote branch. Preserve newer remote commits; use an ordinary fast-forward push only after integration and validation. Never force-push, reset the shared branch, or imply this baseline is LR2. Reconcile the provisional blockers and four policy topics below against the actual LR2 report.

## Preview deployment check

Read-only Vercel inspection confirmed project `travelprox` (`prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn`), team `team_4DmeYQFJsRmDgmNg1LLsxfid`, Git repository `rahjreed/travelprox-site`, branch `preview/multi-tenant-foundation`.

The available baseline has **READY** deployment `dpl_DALYm53mkXttNiKUSqbFJCgqpEW4`, SHA `befa0eb182b83102ee2d154d1b5c4cafac51018b`, Preview (`target: null` in the provider record): <https://travelprox-awgnjbcuj-roger-reeds-projects.vercel.app>.

This confirms deployment completion, not provider-backed acceptance or deployment of the missing LR2 commit. Confirm the new documentation commit's Preview separately after pushing.

## Local validation check

Reused the repository's existing checks against `befa0eb`; no new test framework or duplicate test coverage was added.

| Command | Result |
| --- | --- |
| `npm test` | 432 passed; zero failures, skips or cancellations |
| `npm run build` | Passed; existing Prompterson chunk warning (662.72 kB minified) |
| `node --test tests/integration-build.mjs tests/domain-routing-build.mjs` | 2 passed |

The first build attempt was blocked by sandbox directory access; the same build passed with approved execution outside that sandbox. Tests are isolated regressions and built-output checks, not Firebase/Stripe E2E evidence. No expired diagnostic or domain mutation window was reopened. `npm run test:preview` was not run: its existing script performs diagnostic database writes and temporary Firebase account creation, so it is not a read-only smoke check.

## Remaining launch blockers

This is a carry-forward from [LR1](launch-readiness-lr1.md), updated with the [completed CD4 desktop evidence](managed-domain-activation-cd4.md), pending LR2 reconciliation.

| Priority | Gate | Next action |
| --- | --- | --- |
| P0 | Production identity/data/IAM and billing are intentionally unavailable under Preview/test guards | Separate higher-reasoning production design and release approval; keep guards unchanged here |
| P1 | Actual Firebase onboarding and Stripe sandbox lifecycle acceptance | Execute and record the checklist below; simulated tests do not close it |
| P1 | Public-write abuse budgets, returning-subscriber recovery, legacy/demo treatment and Launch draft rights | Obtain decisions and implement reviewed requirements below in a later session |
| P1 | Customer-owned domain live DNS/TLS cycle and production domain readiness | Separate authorized assignment; do not repeat completed TPX CD4 fixture acceptance or change DNS in LR3 |
| P1 | Commercial/legal terms and operational ownership | Sign off tax, refunds, charge timing, cancellation/recovery terms, support, monitoring and incident ownership |
| P2 | Physical-device and accessibility acceptance | iOS Safari/Android Chrome: keyboard, navigation, checkout return, first publication, recorder permissions/export and assistive technology |

The December 9 CD4 report records approved TPX hostname acceptance, tenant isolation, lead consent, disconnect and cleanup as complete. Its customer-owned domain cycle, production activation, latency/error budgets and cost monitoring remain separate gates. Preserve its evidence and cleanup state.

## Provider-backed Firebase acceptance checklist

Use a disposable approved test identity and workspace, real inbox access and the intended Preview deployment. Record SHA, deployment URL, timestamp, tester, expected/actual result and sanitized evidence for each item. Keep credentials, reset/verification URLs, ID tokens, client secrets and personal lead data out of reports.

- [ ] Confirm the deployment SHA and Preview target; verify the intended Firebase project and authorized Preview domains without changing production settings. Use the existing registration/account flow.
- [ ] Register through email with a selected class. Confirm unverified users cannot provision paid access; receive the actual verification email, follow it, refresh and reach the correct account checkpoint. Verify resend feedback and duplicate-click behavior.
- [ ] Sign out/in; confirm the selected class survives the handoff and account ownership remains server-derived. Observe the existing provisioning retry on a genuine recoverable failure if safely available; do not induce a cloud outage.
- [ ] Request reset, receive the real email, complete reset, verify old credentials fail and new credentials work. Check used/expired link feedback and return to sign-in without recording the link.
- [ ] Exercise Google sign-in, popup cancellation/failure and successful return on an authorized Preview origin. Confirm the expected identity and workspace; check the same-email/account-linking outcome without merging accounts manually.
- [ ] After verified sandbox activation, reach the welcome/Marketing Itinerary and first dashboard; reload and sign in again without a second welcome or duplicate workspace.
- [ ] Publish one first website and an eligible independent funnel using existing flows. Confirm public output, owner-only leads and an isolation workspace with no access. Use synthetic contact data and preserve separate contact/marketing consent.
- [ ] Repeat critical auth and activation return steps on physical iOS Safari and Android Chrome, including virtual keyboard and browser back/refresh.
- [ ] Inventory disposable identities, workspaces, publications and synthetic leads. Use supported cleanup; verify denial after unpublish and record retained data honestly. Preserve founder/complimentary accounts and CD4 fixtures.

## Stripe sandbox acceptance checklist

Reuse [Phase 3C](stripe-phase-3c.md), [native lifecycle](stripe-phase-3b.md), [trial upgrade fix](stripe-phase-3b-upgrade-fix.md) and [retention](stripe-phase-3b-retention.md). The older Phase 3C setup gaps are historical: LR1 later observed variable presence, which still does not establish account compatibility. Verify rather than blindly recreate configuration.

- [ ] Establish the intended Callista Digital sandbox, matching test keys, four active monthly USD Prices ($7/$19/$39/$59), portal configuration and webhook endpoint bound to this Preview. Check required permissions through existing tooling without printing secret values. Stop on any live-mode object or account mismatch.
- [ ] For each class, verify the displayed/server-selected Price, seven-day trial eligibility and actual trial end; registration alone grants no access. Use fresh eligible disposable accounts rather than resetting completed-trial records.
- [ ] Complete real embedded Checkout and explicit hosted fallback, plus cancellation/abandonment and repeated submit/refresh. Verify one customer/session/subscription outcome and no duplicate trial.
- [ ] Exercise provider-documented sandbox success, decline and 3DS/redirect cases. Confirm loading/error/retry states, fixed return destination and resumed verification after closing/reopening the browser. Use only Stripe test payment methods.
- [ ] Verify signed webhook delivery, delayed delivery, retry/duplicate and reordered-event reconciliation using the provider sandbox. Capture sanitized event/object references and resulting workspace entitlement; browser success alone must not activate access.
- [ ] Verify paid renewal and failed renewal with the existing supported sandbox clock/fixture procedure where applicable. Confirm current access behavior, public serving denial and subsequent verified payment restoration without inventing a grace policy.
- [ ] Exercise paid upgrade (pending/failed/successful payment), trial upgrade (original trial end retained), scheduled downgrade and period-end cancellation. Reconcile quote, invoice, effective dates, slots and preserved drafts/public URLs with existing behavior.
- [ ] Replace a payment method through the existing SetupIntent flow, including authentication, decline, processing and retry. Confirm verified masked default and renewal/schedule defaults; retain the old method and preserve retention phases.
- [ ] Verify portal payment/history/change/cancel fallback and existing retention eligibility/once-only behavior with disposable eligible fixtures. Record canceled-subscriber re-enrollment as blocked by current policy rather than bypassing the completed-enrollment guard.
- [ ] Confirm founder lifetime/Super Admin protections and cross-workspace denial with existing safe fixtures. Recheck dashboard/public output after reconciliation.
- [ ] Close/cancel only disposable sandbox resources through supported controls; record cleanup and unresolved retained records. Never use live cards, refund live charges, or alter production webhook/DNS settings.

## Four provisional business-policy implementation requirements

These are the four unresolved policy topics explicitly grouped in LR1's launch checklist. Their match to LR2 remains unconfirmed. **No choice is made and no policy is changed in this phase.**

| Topic and decision needed | Existing implementation boundary | Requirements after approval | Required acceptance evidence |
| --- | --- | --- | --- |
| Public marketing abuse budget: client/publication/workspace limits, windows, burst allowances, response and incident ownership | `api/public.js`, `server/public-marketing.js`; validity, consent and event idempotency exist, but unique events can still incur writes | Review a shared provider/runtime enforcement design; establish trusted client identity, atomic/distributed limits, expiry and bounded storage, legitimate burst behavior, 429/retry handling, metrics, alerts and cost thresholds. Preserve consent, tenant isolation and duplicate-event semantics; evaluate placement before costly database work | Concurrent unique-event abuse, legitimate campaign bursts, retries, spoofed identifiers, cross-tenant isolation and provider outage behavior; measure denied-write costs. Defer security/architecture implementation |
| Returning-subscriber recovery: resume scheduled cancellation, re-enroll after expiry, grace and support fallback | `server/billing.js` blocks prior subscriptions/completed enrollment; `billing-native.js`, `billing-portal.js`, `billing-sync.js` own managed lifecycle and verified access | Define an explicit lifecycle transition matrix; reuse customer/subscription ownership checks, durable operations, idempotency and fresh provider reconciliation. Specify trial reuse, grace, restored data/publications and support copy. Preserve complimentary grants, roles and records; never clear `trialUsed` to work around guards | Scheduled-cancel resume vs fully canceled accounts, failed-payment recovery, double submit, delayed events, payment-required outcomes and exact access-restoration timing. Defer complex billing changes |
| Legacy/demo navigation: retire, relabel or retain; URL compatibility and permitted public assets | `public/legacy-member-access/index.html`, generated auth pages and `scripts/build-member-pages.mjs`; private APIs separately enforce verified membership | Inventory entry links and public bundled resources; apply approved labels/redirects in existing source and generator, document compatibility/support behavior and remove any privileged-access implication. Keep authorization on the server | Old deep links, generated sign-in navigation, mobile/keyboard access and direct private API denial; confirm no subscriber migration/data loss |
| Launch retained-funnel rights: read-only vs editable drafts, migration, rename and unpublish | `server/funnels.js` blocks create/publish/swap/priority without slots; save/rename/migration and existing UI need an explicit operation matrix; `public/member/funnels.js` exposes draft workflow | Define each operation for active Launch, expired access and downgrade states; align server checks, API errors and existing UI affordances. Preserve snapshots, paused publications, drafts, ownership and revisions. Reuse entitlement/catalog logic rather than create a second policy source | Every approved/denied operation by plan and status, downgrade/upgrade restoration, direct API calls, migration and stale revisions; zero Launch publication slots remain unchanged until explicitly decided otherwise |

## Next session handoff

1. Locate and review LR2, establish ancestry, integrate without overwriting newer remote work and rerun only checks justified by its changes.
2. Confirm Preview READY for the integrated SHA; execute provider acceptance with approved disposable accounts/sandbox and record evidence per checklist.
3. Reconcile blockers and policy topics with LR2. Schedule the complex billing, abuse/security and production architecture work for a higher-reasoning session after business decisions.
4. Keep paid launch on hold until owner sign-off and a separately authorized production release. This document is validation/planning progress, not release approval.
