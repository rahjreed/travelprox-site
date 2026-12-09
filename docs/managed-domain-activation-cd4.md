# CD4 managed domain activation

CD4 runs on `preview/multi-tenant-foundation` for the existing Travel Pro X Vercel project and team. The implementation entered this pass at `bcec36b`, with subscriber wording from `173d2d9`. **The Preview implementation and approved TPX live acceptance are complete and cleaned up as of December 9, 2026.** The final desktop evidence below supersedes the earlier cloud-only acceptance limitations. Production activation and a separately approved live customer-owned-domain cycle remain release gates.

## Subscriber experience

- **Your Published Website** provides the original TPX publication link while an address is reserved, activated or disconnected. Disconnect retains the global reservation and the saved publications, funnels and leads.
- **Your TPX Flight Address** is included with active Economy or above. A subscriber can check availability and claim one label per personal workspace before publishing. Publishing an eligible website or funnel, or refreshing domain settings, can advance activation within the approved window. Travel Pro X handles provider setup. The active HTTPS link appears when the application has current verification and an eligible publication.
- **Connect Your Custom Domain** is included with active Business Class or First Class. The subscriber claims the hostname, publishes eligible content, generates and adds the workspace-bound TXT record, then verifies ownership. TPX rechecks that exact proof before touching the provider. The subscriber uses the provider-recommended CNAME or selected A records, and any additional provider ownership record shown by the UI. The TXT proof stays in DNS for later checks. HTTPS must pass certificate-chain and hostname verification before the address can serve content.
- The visible page checks pending activation at 15-second intervals for up to eight checks per attempt. An expired ownership proof needs a fresh TXT challenge. Live provider checks honor their own leases and cooldowns.

## Preview operator controls

| Control | Behavior |
| --- | --- |
| Release scope | The expected project, team and Preview branch must match. `TPX_MANAGED_DOMAIN_HOSTS` accepts up to ten distinct, canonical exact hostnames. `TPX_MANAGED_DOMAIN_ACTIVATION_UNTIL` must be a future UTC timestamp at most two hours ahead. Provider operations require the existing project-scoped Vercel integration. Keep `TPX_CUSTOM_DOMAIN_AUTOMATION=false` and legacy mutation windows closed. |
| Pause and resume | In **Domain Integration → Managed activation controls**, an authenticated Super Admin at the stable Preview origin can pause or resume using the current control revision. An absent control defaults to paused. The adapter rechecks the switch and mutation authorization after token acquisition and before sending a provider write. A provider request already sent can finish. Inspect its exact assignment during cleanup. |
| Retry | Fetch the current claim revision and respect any retry time shown. Only a reserved, eligible, published claim in the active scope may be advanced. Customer-owned hostnames still require current TXT proof. Duplicate or ambiguous Vercel attach responses are reconciled by reading the exact assignment. |
| Audit history | The domain list and history are paginated. A history page can contain no events for that hostname when other domains occupy the workspace page. Continue while a next page exists. New operator retries and disconnections record the operator UID and resulting revision in both the workspace history and platform audit as part of the state transaction. Pause and resume appear in the platform audit. |
| Emergency disconnect | Pause stops new managed provider writes. To stop serving an address, disconnect its current claim, then verify the next hostname and API requests fail closed. Application disconnect retains its provider assignment. For an approved disposable hostname, detach the exact project assignment only after denial is verified, then confirm its absence through cleanup. |

Each public request still verifies the accepted Host, current claim and provider lease, owner, personal workspace, entitlement and publication. Customer hosts expose public routes only, and public API calls perform their own checks. The provider lease is due for a read-only check after five minutes and expires after ten minutes at most. A failed proof or readiness check cannot extend the lease. No tenant mapping or publication content is cached across requests. External DNS and ownership changes are detected on revalidation. Application disconnect and entitlement changes take effect on the next authorized request.

## Validation evidence

- Vercel reported READY Preview deployments for `bcec36b` (`dpl_3Aw8Go2hgfQTFDYHDHnCPvgkVjxb`) and `173d2d9` (`dpl_6nDoNohD5iooo4PRff7TcHbkhULB`). On December 8, 2026, a read-only provider lookup found `tpx-cd4-audit.travelprox.com` verified and assigned to the Preview branch with no redirect and `misconfigured: false`. These are provider records. The cloud proxy returned HTTP 403 at CONNECT for `preview.travelprox.com`; signed-in Firebase, serving TLS, tenant routing and fixture cleanup were not checked live during this pass.
- `*.travelprox.com` is verified and has `gitBranch: null`, with the same recorded update timestamp as the prior audit. A same-scope wildcard is supported by the verifier for eligible TPX labels. This wildcard cannot authorize Preview tenant routing, so the disposable Preview hostname uses its exact assignment. Customer-owned domains require their own exact assignment. Cleanup checks exact attachment absence even when lookup would otherwise fall back to a compatible wildcard.
- The repository regression command and production build passed. An explicit case-level run reported **431 tests passed**. The two built-output checks also passed. Vite reported the existing Mr. Prompterson chunk-size warning. The isolated Chromium fixture exercised the built subscriber scripts at 390 px, including a delayed claim, automatic refresh, plan gating, secure link and disconnect with the original link retained. It also exercised operator pause, resume, retry, paginated audit history and disconnect. Browser responses were simulated, and the server regressions used a memory store and synthetic provider responses.
- The existing [live hostname-path audit](live-hostname-path-validation.md) records 312 live assertions and 420 automated checks for the earlier disposable host `tpx-funnel-audit.travelprox.com`. It covers independent site and quiz paths, membership downgrade, isolation, safe lead attribution, immediate app disconnection and clean provider removal. Its fixture remains closed.

### Routing benchmark

Run `node scripts/cd4-routing-benchmark.mjs after` from the repository root. The script writes samples to `artifacts/cd4-routing-after.json`. The comparison ran the same harness against the routing code at `173d2d9` and the updated code. Each scenario issued eight sequential requests and excluded the first request from its warm median. The fixture models 10 ms per unique Firestore REST read and per transaction begin and commit.

| Route | Warm median before | Warm median after | Unique reads / transactions |
| --- | ---: | ---: | ---: |
| Legacy root | 93 ms | 72 ms | 9 / 1 |
| Migrated root | 113 ms | 93 ms | 11 / 1 |
| Independent site | 144 ms | 123 ms | 14 / 1 |
| Independent quiz | 144 ms | 124 ms | 14 / 1 |

Independent reads overlap inside the same transaction. The benchmark measures routing to the shell only. It excludes the public API, provider revalidation, TLS setup, deploy cold starts and visitor network time. The previous live run reported sampled `tpx-route` values of 368.7–5,431.5 ms, with mixed Vercel cache status. Measure live routing and API separately before rollout.

## Acceptance runbook and production release gates

Steps 1, 3 and 4 below are completed for the approved TPX hostname by the December 9 desktop continuation. Step 2's TPX activation and operator controls passed; its separate customer-owned live DNS cycle remains outstanding. Step 5 remains outside this Preview release.

1. **Finish the authenticated Preview acceptance on the local desktop.** Verify the new commit is READY on the correct Preview branch and sign in at `https://preview.travelprox.com/super-admin/domain-integration/`. Inspect the existing exact CD4 attachment, Firestore fixture and audit evidence before preparing anything. Reuse an unfinished marked fixture and its evidence where available. If the fixture is absent, use **Prepare CD4 disposable workspace** only during an approved window for `tpx-cd4-audit.travelprox.com`. A completed fixture stays closed. Keep general automation and older windows closed.
2. **Verify the managed flow under real infrastructure.** Confirm a subscriber sees Reserved and then Active and secure only after publication, provider verification and valid HTTPS. Exercise operator retry, pause/resume and audit actor/revision. The pre-existing exact attachment can prove reuse and activation. To certify a first-time provider write, first obtain approval for an exact disposable attachment cycle. Test a separate approved, customer-owned disposable hostname end to end with its owner publishing the required TXT and routing records. Check Economy denial for the customer-owned feature and Business/First access. Preserve existing subscriber records and unrelated DNS.
3. **Measure the live serving path.** Use only disposable paths and exclude writes and load tests. Record UTC time, SHA/deployment, TLS validation, root and one independent website/quiz pair, their public API responses, HTTP status, `Server-Timing`, TTFB and Vercel cache status. Include first-request, warm and due-revalidation samples. Verify foreign workspace and private paths remain denied. After disconnect, immediately repeat the shell and API requests and confirm 404s before detaching. Compare with the previous audit as context and agree on launch latency and error budgets using the new samples.
4. **Close Preview safely.** Pause managed activation, expire the managed window and verify those guards through the stable Preview origin. Detach only the exact disposable Vercel project assignment after application disconnect, then run the protected cleanup action and capture provider absence, fixture grant revocation, fixture publication removal and founder record preservation. If provider state is ambiguous, read the project assignment and keep automation paused. Confirm the original wildcard fingerprint and original subscriber publication links.
5. **Require a separate production release decision.** Before any production exposure, approve project/environment and Firestore/IAM boundaries, verify zero overlap with existing host assignments, and confirm operational ownership, account limits and budget. Production activation is currently blocked in code by Preview scope. A later release should default closed, start with a separately approved exact-host cohort and use audit, latency, TLS and quota signals to decide expansion. Rollback pauses provider mutations, disconnects affected application claims and restores the last known-good deployment under the production release process. Exact provider detachment follows verified app denial and separate approval.

### Provider limits and costs

- Confirm the current Vercel plan’s project domain quota, API attachment/verification limits, SSL readiness and permitted Preview assignments with the account owner. The application allowlist of ten is an operational cap. A Vercel `400` or `409` can indicate a duplicate or conflicting assignment. Read it back and stop on foreign scope. Rate limits and outages back off. Customer DNS propagation, CAA and provider ownership checks can delay certificate issuance. [Vercel domain limits](https://vercel.com/docs/limits) · [Project domain API](https://vercel.com/docs/rest-api/projects/add-a-domain-to-a-project)
- CD4 adds no paid service, scheduler, DNS infrastructure or plan changes. Existing usage can still increase Vercel middleware/function requests and compute, transfer, Firestore reads and writes, Google credential exchanges and logging. For example, 100,000 authorized shell requests at the modeled 9–14 reads each represent 0.9–1.4 million Firestore document reads before public API requests, page assets, retries, revalidation or administrative work. Price the full workload using observed usage, existing allowances and the account's current rates. The applicable plan, billing headroom and actual dollar impact remain unverified. [Vercel pricing](https://vercel.com/pricing) · [Firestore pricing](https://cloud.google.com/firestore/pricing)

## Final desktop acceptance — December 9, 2026

The user explicitly approved `tpx-cd4-audit.travelprox.com` and its disposable workspace/attachment cycle in this chat. The December 7 first-time activation used the existing encrypted integration and installed scopes to create the exact Preview assignment automatically. No operator manually attached the hostname, added DNS records or configured a certificate. The persisted claim became connected revision 2, with `vercelVerified`, `dnsConfigured` and `tlsReady` true. Its provider assignment creation/update timestamp was `1796672609903`; retry reused that assignment.

The active probe completed on December 7 even though the chat stopped before its result was collected. It passed 59 assertions, including four independent site/quiz pairs, private and unknown route rejection, a consented Greece lead and identical retry. On resumption, local HEAD was `bcec36b`; the remote branch had advanced to `1285046`. It was fast-forwarded, preserving the other session's domain hardening, LR1 work and unrelated game changes. No game, billing or recording source was edited during this continuation. The previous 312-assertion hostname/path audit was not rerun.

The existing fixture's two-hour grants and managed window had expired. The operator used the newly exposed **Resume unfinished CD4 fixture** control, which invokes the existing guarded `business` operation. It renewed only the two deterministic, marked, active, non-lifetime complimentary fixture grants. It did not repeat Prepare, seeding, migration or submission. Closed audit fixtures were not reopened. Preview commit `34cebae19a03658bb271b8f5dc3424d7eb441cec`, deployment `dpl_F5mUN8LDXNTyV3s27i8g6iwr4UeR`, supplied the final operator and serving checks.

### Live results

Raw request evidence: [managed-domain-activation-cd4-live.json](managed-domain-activation-cd4-live.json). `elapsedMs` measures the complete response, not time to first byte. `routeMs` is the middleware's `tpx-route` value. Assertion counts include status, header, content and equality assertions; they are separate from automated test counts and browser/operator checks.

| Phase | Requests | Passed assertions |
| --- | ---: | ---: |
| Automatic activation/public paths/lead retry, December 7 | 25 | 59 |
| First and repeated independent-path samples | 6 | 12 |
| Root, independent site/quiz and separate public APIs | 18 | 36 |
| Existing funnel serves while activation is paused | 1 | 2 |
| Four website/quiz pairs fail closed after app disconnect | 8 | 16 |
| Original wildcard landing restored; eight fixture platform publications inactive | 9 | 10 |
| **Total** | **67** | **135** |

Authenticated operator checks passed separately:

- Read-only provider revalidation at `2026-12-09T12:11:32.487Z` confirmed the exact Preview assignment, configured DNS and valid TLS.
- Pause rejected safe retry with `managed-activation-paused`. An existing authorized funnel continued serving. Resume permitted a safe read/retry; it did not create another attachment.
- The workspace audit recorded the actual Super Admin actor, successful retry revision **3**, and disconnect revision **4** at `2026-12-09T12:14:12.642Z`. The same state transaction records platform audit metadata. The UI displayed these events.
- Before cleanup, real Firestore evidence showed exactly **one** lead and one submission, source `CD4 managed activation`, funnel `68353aee-7457-4f45-bd3b-84041bf6baff`, entry path `/greece`, publication revision 1, two answers, contact permission true and marketing permission false. The isolation workspace had **zero** leads. Founder role, entitlement and test-billing hashes still matched the original fixture baseline.

Primary workspace: `individual-7fb0da76605aa72a7c63837c5aa7f50b1eec7c1952a5d3d1480e0f74cf336174`.
Isolation workspace: `individual-fc0bb39d68e46d1684c0baa74794dc82b041cf56657c05d8d486b59dadd61469`.

### Measured live performance

On the December 7 CD4 implementation, the first sampled root request took **3796.7ms** in middleware and **5115ms** for the complete HTTPS response. Provider `checkedAt` advanced during that request, consistent with due revalidation; these observations do not isolate every contributor or prove a cold start. The next quiz shell took 615.1ms in middleware. Warm authorization does not repeatedly invoke the provider while its short lease remains current.

On the latest preserved implementation, six sequential Greece shell samples were **1252.7, 731.2, 751.3, 551.9, 600.4, 531.1ms** in middleware. Excluding the first, the warm median was **600.4ms**. This is a small sequential sample, not a load test or a controlled same-deployment before/after experiment. The earlier deterministic benchmark remains the evidence for the code-level read/transaction reductions and overlapped independent reads.

| Route | First sampled middleware / complete response | Next two middleware samples |
| --- | --- | --- |
| Root shell | 521.8 / 1115ms | 373.9, 391.8ms |
| Greece shell | 773.7 / 955ms | 575.4, 506.7ms |
| Greece quiz shell | 523.1 / 901ms | 495.9, 491.2ms |
| Root public API | 409.1 / 2020ms | 365.4, 332.1ms |
| Greece public API | 427.4 / 1315ms | 404.9, 331.3ms |
| Greece quiz public API | 344.0 / 1291ms | 318.2, 344.4ms |

API middleware timing excludes the API function's own independent database authorization and response work; therefore it is smaller than complete API time. Shell samples had mixed Vercel HIT/MISS headers while API samples were MISS. All retained no-store controls. The application still reads authorization state afresh, and the mutation checks demonstrated next-request denial. No cross-request tenant cache or browser-supplied routing authorization was introduced. Provider/TLS checks and complete API latency remain launch performance considerations; an owner-approved latency/error budget and production-like regional sampling remain necessary.

### Final regression and cleanup

The final preserved branch passed **432 Node tests**, zero failures, plus **2 built-output checks**, for **434 automated tests/checks**. The production-mode bundle built successfully with the existing Mr. Prompterson large-chunk warning. This is a build mode, not a production deployment. Existing tests cover simultaneous claims, reserved/duplicate names, ownership, membership downgrades, independent paths, retries, provider ambiguity, rate limits, TLS/ownership failures, isolation and link/content preservation.

The kill switch was paused before final disconnection. All eight tested host website/quiz routes returned 404 before provider removal. Only the exact CD4 assignment was removed through Vercel's project domain controls; no DNS records were changed. Bounded cleanup independently confirmed exact attachment absence and returned:

```json
{"providerAttachmentAbsent":true,"fixtureMembershipsRevoked":true,"fixturePublicationsRemoved":true,"protectedFounderRecordsUnchanged":true,"cleanedAt":"2026-12-09T12:15:48.040Z"}
```

Drafts, snapshots, the single synthetic lead, operation receipts and audit records remain as evidence. Fixture publications are inactive and both grants revoked. The managed window is explicitly expired to `2000-01-01T00:00:00.000Z`; the managed switch is paused. General `TPX_CUSTOM_DOMAIN_AUTOMATION` remains false, and older audit/mutation windows remain closed. The final Preview deployment loads the closed window; completion evidence remains readable without reactivating grants.

The exact host again serves the original generic wildcard landing. The original five project assignments retain their bindings, redirects, verification flags and timestamps; wildcard `updatedAt` remains **1789939759011**, branch null. Production was independently observed at `dpl_8iDnRvAKn7AWVc2vBCh1q7FKthrp`, commit `8407dc7d4ba1b13b14dd4225b31b2c8c67180981`, before and after this continuation. That unrelated release is preserved; this task made no production deployment.

### Controlled production activation plan and costs

1. **Approve the commercial account and budget.** The dashboard reports Hobby. Current documentation lists 50 project domains on Hobby and a 100,000-domain soft cap on Pro. Vercel currently lists Pro at **US$20/month**, with US$20 included usage credit, before applicable taxes and additional usage/seats. Confirm commercial plan eligibility and the actual account quote with the owner; no purchase, trial or plan change was performed. CD4's added fixed infrastructure cost is **US$0** on the existing setup; runtime/database usage still consumes existing allowances and can incur variable cost. [Vercel limits](https://vercel.com/docs/limits), [Vercel pricing](https://vercel.com/pricing).
2. **Reuse the existing wildcard in its existing production environment.** Deploy a separately approved schema-compatible production reader; do not move the wildcard to Preview or replace its DNS. One wildcard can serve reserved `name.travelprox.com` labels and all authorized funnel paths without per-subscriber attachments. Keep exact assignments authoritative: a foreign/conflicting exact assignment must never fall back to the wildcard. Current code supports same-scope wildcard verification but intentionally rejects production's wildcard on Preview. Production environment/identity/datastore/IAM and null branch bindings require an explicit production-specific implementation and review; removing the Preview guard alone is insufficient. Wildcard TLS renewal requires provider DNS-challenge access; preserve the existing verified setup. [Vercel wildcard setup](https://vercel.com/docs/domains/working-with-domains/add-a-domain).
3. **Canary a small, named subscriber cohort.** Keep provider writes disabled by default and preserve a server-owned allowlist, bounded expiry, audited kill switch, fresh membership/owner/publication checks, required consent and ten-minute maximum provider leases. Use the shared wildcard for TPX names; use exact project attachments only for separately ownership-verified customer domains. Do not enable unrestricted provider automation.
4. **Approve one customer-owned disposable live test separately.** Publish its real TXT proof and provider-recommended routing records, preserving unrelated DNS, then verify SSL, independent paths, expiry, downgrade and disconnect. No new customer-owned hostname or DNS edit was authorized for this run, so its complete live DNS/certificate cycle remains a launch gate; existing automated and earlier controlled custom-domain evidence is retained. Do not advertise broad custom-domain activation as production-ready until this gate passes.
5. **Set usage, latency and outage limits before expansion.** The shared wildcard removes per-TPX-name attachment operations, not public-request database/compute costs. Budget the complete site assets, shell and API workload, five-minute provider revalidation, retries and Firestore writes. Avoid paid schedulers or caching services unless separately approved. Honor provider Retry-After and lease backoff, stop on ownership/scope ambiguity, and monitor SSL/ownership failures and provider saturation. The local ten-host scope is an operational cap, not the provider's quota.
6. **Use a data-preserving emergency procedure.** Pause new provider mutations, disconnect affected application claims, confirm request denial, then detach only explicitly approved exact assignments. Preserve reservations, drafts, snapshots and leads. Never remove or repoint the production wildcard as a routine rollback, and never roll migrated workspaces back to a pre-funnel reader. Resume/expand only after explicit release-owner review of audits, costs and error budgets.
