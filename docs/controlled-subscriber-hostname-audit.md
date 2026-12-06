# Controlled subscriber hostname activation — final results

Date: December 6, 2026. Branch: `preview/multi-tenant-foundation`.
Implementation deployed and live-tested: `b823fbdaa84c4950ff0fb401f16f3f5323ad5959`.
Preview deployment: `dpl_zeWBcCsWBfKppGVKoQABmeEX6rPx`, READY, alias https://preview.travelprox.com.

## Architecture finding

See [subscriber-funnel-architecture-review.md](subscriber-funnel-architecture-review.md). The requested one-host/multiple-independent-funnel-path model is **not implemented**. Current routing serves one website publication per workspace plus multiple quizzes and existing publication/marketing links. Live `/greece`, `/africa` and `/china` checks all returned 404. No major architecture restructuring was performed. This is a remaining launch blocker for the stated subscriber experience.

## Safety and execution

The approved hostname was exclusively `tpx-audit.travelprox.com`. Before attachment, the exact Vercel assignment returned 404, the hostname served the generic wildcard TPX landing page, and a normal transactional CD3 claim successfully reserved the name for the disposable workspace in real Firestore. No foreign claim was replaced.

Two isolated subscriber records/workspaces were provisioned through existing backend functions in `travel-pro-x-dev`, with marked, temporary, non-lifetime complimentary Business entitlements. They were controlled by the founder's verified Super Admin session; no disposable Firebase Auth account was created or signed into. Neither fixture used Stripe. Both published disposable websites and quizzes through the existing save/publication logic. This verifies deployed browser → API → real Firestore functionality, but not disposable-subscriber signup/sign-in or an authenticated Lead Studio browser session.

Only the exact name was temporarily attached to project `travelprox`, branch `preview/multi-tenant-foundation`. General automation remained disabled throughout. The installed encrypted integration supplied short-lived credentials for read-only provider verification. Exact team/project/branch association, DNS configuration and TLS all passed, and the claim became effectively connected. No DNS records or certificates were manually configured. Forced read-only provider revalidation passed. The existing token health control separately confirmed `renewalVerified: true`, `cachedReuseVerified: true`, and `mutationsEnabled: false`; no credentials were returned.

## Test results

| Check | Result |
| --- | --- |
| Targeted Node domain, routing, authentication, backend and integration regressions | **223 passed, 0 failed** |
| Built customer public-shell allowlist and shared quiz-preview checks | **2 passed, 0 failed** |
| Production build and Preview build | **Passed**; existing large Mr. Prompterson bundle warning only |
| Live HTTPS personalized website → connected quiz | Passed |
| Campaign `/go/` redirect retaining the same hostname | Passed; `utm_source=Controlled hostname audit` |
| Required name/email/contact permission gate | Passed; empty submission remained blocked |
| Live quiz answers, results, optional video and CTA | Passed; Greece result, Vimeo embed URL and correct external CTA with `noopener noreferrer`; external media playback is not guaranteed |
| Separate optional marketing consent | Passed, left false |
| Live owning-workspace lead persistence and analytics | Passed, verified through the existing server `listLeads` path against real Firestore |
| Duplicate submission | Passed, identical retry returned identical result and created one lead only |
| Reused event ID with changed answers | Rejected, HTTP 409 |
| Foreign workspace publication and quiz submission | Rejected, HTTP 404; no foreign lead created |
| Dashboard, Super Admin, member/admin/billing APIs and login through test hostname | Rejected, HTTP 404 |
| Unauthenticated operator API / foreign-origin request | Rejected, HTTP 401 / 403 |
| Standard platform `/p/` and `/q/` URLs | HTTP 200 while fixtures were published |
| White labeling | No visible Powered by TPX branding on eligible fixture website/results; infrastructure styling unchanged |
| Mobile website/contact/results | 375px viewport, 360px content width excluding scrollbar, no horizontal overflow |
| Desktop result | 1280px viewport, 1265px content width excluding scrollbar |
| Provider/TLS revalidation and token renewal/reuse | Passed |
| Application disconnect before provider removal | Root, site API and quiz API all immediately HTTP 404, `private, no-store` |
| Exact provider attachment removal and fixture cleanup | Passed |
| Original wildcard behavior restored | HTTPS 200, title `Travel Pro X \| Independent Travel Marketing Technology` |

**225 distinct automated checks passed, zero final automated failures.** The five additional live API assertions (duplicate retry, changed payload, foreign quiz, missing authentication and foreign origin) all passed. Browser and manual-provider checks above are reported separately, not inflated into the automated total. Initial local HTTP test attempts encountered sandbox network denial and Node certificate-store configuration; final checks used Windows system CA trust with TLS verification preserved. A connector briefly returned HTTP 400 immediately after assignment removal; both the browser and a later independently validated HTTPS request confirmed the original landing page at HTTP 200.

## Real Firestore evidence

Primary workspace: `individual-e27d3fa879b7b4cab16b00092bb7284623e9198d694bd395ba98454b4e75cee9`.
Isolation workspace: `individual-74d19251b11effbf771c28450733dd42ea063d8cf2818a0f22c68cbbee0c3f11`.

Baseline: zero leads in each workspace. Final primary leads: exactly **2** (one browser campaign submission and one idempotent API retry test); secondary workspace: **0**. Each primary lead contains two answers, `contactConsent: true`, `marketingConsent: false`. Sources were `Controlled hostname audit` and `Controlled retry validation`. Analytics confirmed two submissions and two leads, one for each source. Repeated identical requests did not increment these counts. Founder entitlement, test billing record and Super Admin hashes matched before and after operations.

## Timing and caching

Observed `Server-Timing: tpx-route` values were 665.2ms on the first explicitly sampled publication read, 762.0ms on a foreign-publication denial, then 892.2ms, 607.9ms and 544.6ms for three sequential successful publication reads. These measure server route resolution, not complete browser load, guaranteed cold-start latency or a service-level objective. Successful publication responses had `Cache-Control: no-store`, `CDN-Cache-Control: no-store`, `Vary: Host`, and Vercel cache MISS. No tenant authorization/database checks were removed to improve these numbers. Latency remains a launch performance consideration; wider regional/load measurements were not performed.

## Cleanup and final state

Application disconnect returned revision 3 with `effectiveConnected: false`. Provider removal was then completed for **only** `tpx-audit.travelprox.com`. The operator cleanup independently checked that the provider assignment was missing before revoking both marked fixture memberships and removing their four known publication snapshots. Cleanup returned:

```
providerAttachmentAbsent: true
fixtureMembershipsRevoked: true
fixturePublicationsRemoved: true
protectedFounderRecordsUnchanged: true
cleanedAt: 2026-12-06T21:07:18.768Z
```

Disposable drafts, subscriber records, synthetic leads, audit records and disconnected claim tombstone remain as evidence; no working subscriber data was removed. The test hostname is no longer serving fixture content. Original project-domain assignments were independently reread after removal: Preview, wildcard, apex redirect, www and vercel.app all retained their original branch/redirect bindings and timestamps. Wildcard `updatedAt` remains `1789939759011`, branch null; apex remains redirected to www. No production deployment, wildcard, DNS, billing, Coconut Escape or unrelated system was modified. No DNS restoration is necessary.

The Preview-only `TPX_SUBSCRIBER_DOMAIN_AUDIT_UNTIL` was expired after testing; final deployment loads that disabled window. `TPX_CUSTOM_DOMAIN_AUTOMATION` was never enabled. The endpoint permits only bounded inspection/cleanup outside the window, and a completed fixture cannot be prepared again. Existing integration authentication, encrypted renewal and provider restrictions remain intact. No new Vercel API function was introduced.

## Changes and launch limitations

- `server/subscriber-domain-test.js`: fixed-host, verified Super Admin fixture lifecycle and real Firestore evidence, origin restrictions, short operation lease, scoped cleanup and founder safeguards.
- `server/domain-test-scope.js`, `api/admin.js`, `server/vercel-integration.js`: expiring Preview/project/team/branch scope, existing-function dispatch and safe status.
- `public/super-admin/domain-integration/{index.html,setup.js}`: operator-only test controls.
- `public/member/domains.js`: simple managed TPX activation statuses; no subscriber DNS/SSL tasks. Customer-owned domain instructions are retained.
- `tests/subscriber-domain-audit.test.js`: authorization, exact input/window scope, lifecycle, ownership, isolation, founder preservation and cleanup regressions.
- Architecture and execution reports in `docs/`.

Remaining gates: implement independent workspace-owned path-based funnels and actual funnel-count limits; decide quota treatment of existing standalone quizzes before migration; approve and implement a production-safe managed activation rollout separately. General activation is intentionally disabled, so subscriber reservations currently need operator handling. This test did not attach a customer-owned domain, test physical devices/multiple browsers, re-run disposable Firebase sign-in, or simulate real provider revocation while serving. Existing regression coverage covers custom-domain ownership, entitlement expiry and fail-closed provider behavior. Existing platform-hosted publication links remain supported.

Recommendation: the current single-site personalized hostname foundation passed this controlled live test and was safely cleaned up. **Do not treat it as readiness for the requested multi-funnel public launch or enable broad hostname automation yet.** No manual DNS action or cleanup remains for the owner.
