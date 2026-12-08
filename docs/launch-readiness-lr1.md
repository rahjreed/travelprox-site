# TPX launch readiness audit · LR1

**Release status: hold paid launch.** The feature freeze remains in effect. This audit started at remote Preview commit `3ae8934` on `preview/multi-tenant-foundation`. Source review, isolated browser runs and read-only Vercel configuration checks were performed on December 8, 2026. Production, Stripe and DNS were left untouched.

## Continuation from `6b5596f`

The earlier audit and verified registration, recovery and mobile evidence remain applicable. This pass focused on the hosted-checkout return, first independent funnel, and subscriber navigation and reporting gaps. It used loopback-only Chromium, in-memory workspaces and synthetic payment events. No live Stripe or Firebase calls were made.

| Batch | Verified checkpoint |
| --- | --- |
| 1 · Acquisition and onboarding (`3587efd`) | Replaced the inactive Home controls with working anchors, and the mobile menu closes when following a destination. The pricing section clears the fixed header and describes the planned trial as eligibility-dependent. Chromium verified Home and Memberships at 390 and 1440 px, simulated a hosted checkout return and Economy welcome, and opened the Marketing Itinerary. The fresh Economy test workspace saved and published its first site, enabled My Funnels, created an independent site and quiz, and published both. The public reads served the new site and quiz independently of the original root. The targeted Flight Plan Quiz and funnel suite passed **20 cases**. |
| 2 · Billing and entitlements (`1ab77bc`) | All **148 isolated billing cases** passed. The additional regression used the actual webhook handler with signed synthetic raw payloads. A verified trial enabled publication, a failed renewal stopped public serving, the repeated event had no additional effect, and a subsequent verified paid invoice restored the original publication and URL. Existing tests cover the four prices, duplicate checkout prevention, plan changes, cancellation and complimentary grants. Stripe settings were carried forward from the earlier read-only evidence. |
| 3 · Subscriber integration (`3c26c55`) | Smart Marketing Links offers only currently published eligible destinations for new links and preserves existing saved links. Lead Studio discards late responses when the funnel changes and prevents overlapping requests for more results. Migrated Brand Studio links directly to Domain Management and Analytics has a primary page heading. At 390 px, Chromium followed a Smart Link with campaign attribution, recorded a synthetic consented lead in the isolated workspace, verified that a stale filter response was ignored, and checked the Domains entry point and Economy gate. The targeted suite passed **108 cases**. |
| 4 · Release documentation | Production remains gated. The final regression run passed **432 cases** and **two built-output checks**, and the production build succeeded with the existing Prompterson chunk-size warning. |

CD4 was left for the founder's separate authenticated desktop assignment. This continuation made no CD4 fixture, provider, DNS or configuration changes and reused the prior read-only evidence below. Live mailbox delivery, Google sign-in, provider-backed checkout and 3DS, and physical-device acceptance remain open.

## Findings by priority

| Priority | Finding | Decision or evidence required |
| --- | --- | --- |
| P0 | **Paid production enrollment is unavailable by design.** The shared API guard and GCP identity exchange require Preview. Checkout, signed webhooks, records, Price validation and the account UI explicitly require a Stripe test account and test objects. | Approve a separate production release for identity, data/IAM, Stripe, pricing, webhook routing, plan changes and recovery. Exercise the approved enrollment and lifecycle acceptance plan before offering paid access. Avoid treating a Preview deployment or a Stripe flag as launch approval. |
| P1 | **Public marketing writes have no verified abuse budget.** Public quiz submissions and view events are intentionally anonymous. Body limits, live publication checks and idempotency cover validity and duplicate retries. The application has no explicit per-client/per-publication request budget for new events, and the Vercel project reported the default firewall with no custom active configuration. | Approve request and write-rate limits, monitoring and alert ownership for `POST /api/public`. Include legitimate campaign bursts, abuse, 429 handling and cost thresholds. Rate controls already present in other flows include domain cooldowns and activity attempt caps. |
| P1 | **Returning subscribers lack a verified recovery journey after cancellation/access expiry.** The checkout record blocks starting another enrollment after a completed trial. Account and portal flows cover managed subscriptions, billing history and payment updates. No supported self-serve re-enrollment path was found in the audited code. | Decide how a subscriber renews after cancellation, resumes a scheduled cancellation, or gets help after a failed renewal. Define grace policy, support fallback, and when to restore data access. Verify the approved recovery path and user copy before launch. |
| P1 | **Real provider onboarding and device acceptance remain open.** Browser fixtures reached the checkout selection, simulated activation and first site and funnel publication. Firebase email/link delivery, Google sign-in, authenticated handoff, embedded Stripe/3DS and post-webhook activation still need provider-backed checks. | Run the desktop acceptance sequence below with an approved disposable account and sandbox. Validate actual verification/reset delivery, authorized domains, webhook binding and the subscriber’s first login after activation. |
| P1 | **Legacy/demo navigation is still publicly discoverable.** Sign-in links to the demo dashboard and temporary legacy shared-code page. The legacy page gates bundled resources in the browser, so its code cannot authorize paid access. Audited subscriber APIs enforce their own verified identity and membership checks. | Approve retirement or explicit demo labeling for launch. Confirm public assets and navigation carry no privileged access expectations. Preserve the legacy URLs until that decision. |
| P1 | **Confirm Marketing Funnels access policy for Launch.** Launch cannot create or publish independent funnels and has zero published slots. The existing library can show retained workspace drafts, and several draft operations remain available by design of the current server path. The same My Funnels entry is shown next to launch-eligible creator navigation. | Define whether Launch should retain read-only or editable prior work, including migration, draft edits and renames. Align UI and API policy after approval without deleting paused publications or drafts. |
| P2 | **Dashboard hierarchy and mobile copy need a usability pass.** At 390 px the account line and long My Funnels link appear above the dashboard header, taking two lines before the main task. The checked primary controls were reachable in Chromium. | Consolidate frequent navigation into the existing dashboard structure. Check physical devices and keyboard/screen-reader behavior before changing layout. |
| P3 | **Broaden compatibility coverage after the launch gates are closed.** Current browser work covers representative Chromium widths and prior template checks. | Extend coverage to additional templates, external media systems and browser/assistive-technology combinations based on live usage. |

## Registration through first publication

| Journey step | Verified evidence |
| --- | --- |
| Registration and sign-in | Built pages were exercised in Chromium using intercepted Firebase responses. Registration reaches the account checkpoint. The email path and keyboard submission work, and switching between registration, sign-in and recovery keeps the existing plan preference. Profile fields for company and objective remain available in Account. |
| Email verification and recovery | Chromium verified the unverified checkpoint, resend feedback, refresh, a simulated workspace outage with a visible retry, and a retry that reaches enrollment. Password-reset confirmation and return to sign-in were exercised. Mail delivery, link behavior on a different device and Google’s popup require provider-backed checks. |
| Flight Plan Quiz and recommendation | Browser completed all ten questions and followed the recommended plan to registration. Changed the selected class and verified it reached the account checkpoint and checkout selector. The existing quiz regression enumerates all 4^10 answer combinations and checks the needs-based rules. |
| Checkout handoff and dashboard | Browser rendered the selected class in the test checkout summary. The billing regressions verify the sandbox request and activation paths. A separate newly provisioned in-memory Economy account reached the authenticated dashboard through the real server account/entitlement logic. |
| First website | At 390 px, the new Economy account saved its first site in Brand Studio, published it through the member handler, and opened the public site. Domains & Publishing showed the same original publication link and disabled the customer-owned domain action on Economy. |

**Preview fixes shipped in this audit**

- Registration now carries the subscriber’s selected plan to enrollment. Auth links preserve the preference through sign-in and password recovery. The allowlisted plan remains a preference, with price and eligibility controlled server-side.
- Removed registration fields for company and marketing objective that were displayed but never saved. Email auth forms now have native required-field validation, mobile autofill hints and keyboard submission.
- If workspace provisioning or retrieval fails after verification, the subscriber gets a visible retry. Sign-in now links to account creation without suggesting that registration starts a trial.

## Billing and entitlements · read-only

| Individual class | Monthly USD | Simultaneous publication slots | Customer-owned domain / white label |
| --- | ---: | ---: | --- |
| Launch | $7 | 0 | No |
| Economy | $19 | 2 | No |
| Business Class | $39 | 5 | Yes |
| First Class | $59 | 10 | Yes |

The public catalog and server constants agree. Price validation requires the expected active sandbox Price, exact USD amount, monthly licensed recurrence, and the correct product metadata. Registration grants no trial or paid access. Eligible sandbox Checkout starts a seven-day trial. A completed enrollment or protected membership prevents duplicate enrollment. Checkout binds the workspace, user, customer and attempt, selects the Price on the server, and supports hosted fallback when embedded readiness is missing.

Preview project metadata showed branch-scoped test checkout, sync, native changes, portal and embedded flags enabled. All four Price entries, portal configuration entries, the publishable key and secret/signing configuration entries were present. No credentials were decrypted. Presence does not establish key/account compatibility, actual product settings, Stripe portal behavior or active webhook delivery.

- **Webhook and failed payments.** The webhook checks the raw body and signature, test mode, event type and customer/subscription binding. Receipt and entitlement updates are transactional. Sync retrieves current Stripe state for reordered events. Active access requires a matching paid invoice or verified valid trial. Past-due, paused, unpaid, expired and canceled states lose access under the audited policy, and failed pending upgrades do not replace verified access.
- **Plan changes and cancellation.** Regressions cover a quoted paid upgrade with pending payment, trial upgrades that preserve the original trial end, scheduled downgrades, period-end cancellation, expired quotes, duplicate attempts, hosted portal fallback and retention. Actual invoices, proration display, tax policy, retry rules, cancellation receipts and webhook delivery in the intended environment require owner sign-off.
- **Complimentary and enforcement.** Time-limited and lifetime grants use audited Super Admin actions. Billing synchronization protects complimentary access and roles. Server checks re-read workspace ownership, membership status, plan and expiry. Downgrades pause excess publications without deleting content. Public serving and customer domains enforce their own eligibility.

Prior lifecycle evidence and sandbox acceptance notes remain applicable. [Embedded enrollment and payment methods](stripe-phase-3c.md) · [Native changes](stripe-phase-3b.md) · [Trial upgrade fix](stripe-phase-3b-upgrade-fix.md)

## Subscriber integration and mobile readiness

Simulated Chromium at **390 × 844** and **1440 × 900** loaded the dashboard, Brand Studio, My Funnels, Quiz Builder, Prompt Studio, Smart Marketing Links, Lead Studio, Analytics, Marketing No-Crash Course, Marketing Itinerary, Mr. Prompterson launcher and Domain Management, plus registration, sign-in and reset. None of those sampled pages exceeded the viewport width. The 390 px dashboard showed the fixed tab bar below the itinerary action, and the tested auth and publication actions were reachable. This did not exercise every responsive state, physical touch keyboard, zoom setting, sticky-element interaction, camera or microphone permission, or Stripe iframe. Use the physical-device gate below.

| Integration | Evidence and remaining boundary |
| --- | --- |
| Brand Studio, My Funnels and Quiz Builder | Current browser pass loaded each. The first-site test verified the new-account save-to-publication flow. Prior Preview QA covered all sixteen templates, website/quiz flows and live independent funnel paths, with current regressions covering migration, slot limits, swaps and isolation. |
| Prompt Studio and Mr. Prompterson | Current browser test submitted a topic to the real member handler in memory and received a generated prompt. The recorder launcher loaded. Existing regressions cover dashboard return and reward/recording session validation. Real permission prompts, audio/video capture and export need a physical-device check. |
| Smart Marketing Links, Lead Studio and Analytics | Current browser states loaded. Existing tests and prior live evidence cover scoped attribution, independent consent, owner-only leads and analytics, and safe export. The pass did not generate redundant live traffic or leads. |
| No-Crash Course and Marketing Itinerary | Both loaded, including the new-account path to the first Marketing Brief. Existing automated checks exercise server-owned lesson state, routing, progression and replay protections. |
| Domain Management | Browser verified the canonical published link and Economy gating. Existing CD4 regressions and the prior live hostname-path audit cover domain and routing semantics. Live CD4 acceptance is a separate desktop assignment. |

[Prior Preview browser integration](preview-integration-audit.md) · [Live hostname-path validation](live-hostname-path-validation.md) · [CD4 runbook](managed-domain-activation-cd4.md)

## Security and CD4 preservation

- Firebase verification checks signed identity and live account status. Private operations recheck workspaces, current membership and grants. Firestore rules scope direct reads and deny client writes. Super Admin authorization is checked server-side. Public marketing routes expose published assets and bounded schemas. Consent is required for contact collection and separate from optional marketing consent. Lead ownership and funnel attribution are server-derived. Existing negative regressions cover unauthorized identity, suspended memberships, cross-tenant requests and private routes on subscriber hosts.
- Server errors return bounded public messages. Diagnostic access requires Preview, an unexpired window and a dedicated secret. Read-only Preview metadata showed the diagnostic window expired on November 30. The feature flag is still set, so expiry continues to be material. Keep internal diagnostics, test fixtures and test-only routes out of paid production decisions. Review monitoring, ownership and lead retention in the production release.
- Read-only Vercel evidence confirmed `tpx-cd4-audit.travelprox.com` remained verified, attached to the requested Preview branch, and was the only exact host in the managed allowlist. Its activation window expired at 21:34 UTC on December 7 and general custom-domain automation was false. The earlier subscriber, funnel audit and mutation windows were also expired. The production wildcard still had no branch assignment and retained its prior update timestamp. No attempt was made to access the private fixture, reopen a window, change DNS or detach its assignment.

## Prioritized launch checklist

1. **P0 · Approve the production release boundary.** Assign engineering and account owners. Configure and validate purpose-specific identity, Firestore/IAM, Stripe/webhook and entitlement boundaries through a separately approved implementation. Sign off currency, monthly terms, tax, trial and charge timing, refunds, cancellation and payment recovery.
2. **P1 · Close abuse, recovery and access-policy gaps.** Define public write budgets and monitoring, establish support and re-enrollment procedures, decide Launch draft rights, and settle legacy/demo navigation. Confirm support can recognize failed payment, pending upgrade, scheduled cancellation, and canceled access without exposing subscriber data.
3. **P1 · Complete provider-backed desktop acceptance.** On a disposable account, check email signup, inbox verification, sign-in, reset, Google authorization, checkout/activation return and correct entitlement. In an approved sandbox, check hosted/embedded availability, 3DS, declined payment, webhook retry, cancel at period end, upgrade/downgrade effective dates and recovery. Confirm one first website publishes and only the owning workspace receives its test lead. Keep live billing off during this work.
4. **P1 · Finish the separate CD4 assignment before advertising managed domains as available.** Inspect the existing CD4 fixture with Super Admin on the local desktop and follow the approved CD4 runbook. LR1 does not authorize reopening the activation window or repeating fixture preparation.
5. **P2 · Exercise physical iOS Safari and Android Chrome.** Verify registration with the virtual keyboard, modal navigation, the checkout surface and external return, dashboard tabs under scroll, first publication, and recorder permissions/export. Document any release blockers found.
6. **Release decision.** Record evidence against the above checklist, confirm the tested Preview SHA, deployment health, owner approvals, and rollback/reconciliation steps before scheduling a separate production release.

## Test results

- Targeted identity-adjacent enrollment, billing, itinerary and recording-return suite passed **155 cases**. The earlier full regression passed **431 cases** and **2 built-output checks**. The production bundle built with the existing Prompterson bundle-size warning.
- No live authentication session or cloud runtime credentials were available for provider acceptance. The isolated browser runs used built assets, real memory-backed member/public handlers where applicable and synthetic identity or billing responses where required. No physical-device or live financial test was executed.
