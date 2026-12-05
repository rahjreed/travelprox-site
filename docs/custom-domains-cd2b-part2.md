# CD2B Part 2 — controlled Preview domain lifecycle

Baseline: `9bbcfaff33a8308e717dc5b40f2182ad0ceee79d`. Authorized test hostname: **tpx-test.callistadigital.com**. The owner explicitly authorized replacing only this hostname's wildcard landing-page behavior temporarily. The apex, wildcard DNS records, other subdomains, billing, production and No Time to Share are outside scope.

## Existing state verified before testing

Vercel integration installation `icfg_8qBg1eFgdGZysok6UjJpj6Bp` belongs to the intended team, grants access only to the TPX project, and has Installation Read, Projects Read/Write and Domains Read/Write scopes. No additional financial, environment-write or deployment permissions are requested. Before attachment, the test hostname was absent from the TPX project's domain list; DNS resolved to existing Vercel wildcard destinations, and HTTPS returned the Callista Digital landing page. The wildcard override therefore requires the explicit authorization recorded in this assignment. No DNS records are modified by the agent.

## Connection and SSL readiness

The existing authenticated member verification path still requires the exact, workspace-bound TPX TXT challenge before provider operations. It verifies the exact project/team/Preview branch attachment and provider DNS configuration. Only then does a bounded TLS handshake run against a pinned public DNS address on port 443, with SNI for the hostname, normal CA-chain and hostname verification, TLS 1.2 minimum, and at least fifteen minutes of certificate validity remaining. No HTTP bodies, redirects, custom ports or credentials are used for the probe. Private, loopback, link-local, reserved and mapped addresses are rejected, including mixed public/private DNS answers.

Only a confirmed TLS result produces a `connected` record with schema-version-2 provider evidence. Missing TLS produces `tls_required`, not access. The certificate check does not independently prove TPX ownership: the TXT and exact provider assignment checks remain mandatory.

## Periodic revalidation and expiration

Provider evidence has a ten-minute hard lease and is due for revalidation after five minutes. Requests to an active custom hostname trigger due revalidation; inactive domains expire without background work. This is demand-driven periodic validation, not an unattended wall-clock scheduler. No paid scheduler, cron service, new serverless function or production schedule is introduced.

Revalidation is read-only at Vercel: it cannot attach, reassign or restore a missing domain. It repeats TXT ownership, exact provider assignment/DNS and TLS checks before extending a lease. A Firestore lease coordinates workers. Failures invalidate the serving lease immediately; retries back off from thirty seconds to five minutes. Definitive missing ownership, missing attachment or scope mismatch marks the claim failed and requires a fresh owner verification. Transient failures can recover only with fresh evidence. No stale-on-error content is served. External transfers are detected at the next due check (bounded by the cache/lease window), rather than instantaneously through a webhook.

Disconnect is an immediate application kill switch even while a verifier is running. In-flight work cannot reconnect a disconnected claim. Global hostname reservations remain tombstones; no cross-workspace release or reassignment is introduced. Safe provider cleanup reads the exact Preview assignment, checks the disconnected owning claim/revision immediately before DELETE, never uses force, and confirms absence afterward. Ambiguous writes are reconciled with reads instead of blindly replayed.

## Latency controls

Firestore duplicate document reads are memoized only inside the same transaction attempt/snapshot, returning independent clones; no tenant/publication data is cached across requests. GCP keyless impersonation credentials are cached in memory only, keyed to the current Vercel OIDC identity, single-flight, capped below their ten-minute lifetime and renewed before expiry. The Vercel identity is retrieved before reuse. These changes remove repeated federation calls and duplicate reads without relaxing per-request ownership/membership checks. Middleware supplies a generic `Server-Timing: tpx-route;dur=…` metric. Customer responses and APIs remain no-store.

Live cold/warm latency measurements are pending the DNS/attachment acceptance cycle. Synthetic timing is not reported as live performance.

## Controlled test configuration and operator workflow

Existing eight CD2A-Auth variables remain server-only and unchanged. Add only on Preview branch `preview/multi-tenant-foundation`:

| Variable | Requirement |
| --- | --- |
| `TPX_CUSTOM_DOMAIN_TEST_HOSTNAME` | `tpx-test.callistadigital.com` |
| `TPX_CUSTOM_DOMAIN_AUTOMATION` | `false` until safety tests pass and TXT proof is published; restore `false` after testing |
| `TPX_CUSTOM_DOMAIN_MUTATIONS_UNTIL` | For the attachment/removal test only: a UTC ISO timestamp no more than two hours ahead. Expired, missing or overly broad windows deny provider writes. |

The reserved-platform-domain exception permits only this exact Callista test hostname when configured on the correct Preview branch. All test-domain member operations require a Super Admin; the apex, wildcard and other Callista subdomains remain reserved. The test operator endpoint is in the existing `/api/admin` function, requires verified Firebase identity, live Super Admin role and the stable Preview origin, accepts no caller-chosen hostname/workspace/UID or discount/price data, and has operation cooldowns.

The Super Admin integration page has a controlled validation panel:

1. **Verify token renewal** exercises the real short-lived token renewal path using an operator-only validity threshold, verifies installation/project association and confirms cached reuse. It returns booleans and expiry only, never tokens or secrets.
2. **Prepare isolated test** creates a separate temporary complimentary Business Class fixture, quiz, website and campaign using existing provisioning/publishing functions. It never edits the founder workspace or Super Admin grant. It creates a workspace-bound TXT challenge; the exact public DNS record is shown in the operator response. Repeating Prepare rotates the challenge.
3. The owner adds that exact TXT record, leaving website DNS unchanged. Only after the proof resolves do we enable the short mutation window and run **Verify DNS and TLS**. Provider-returned ownership/DNS recommendations, if needed, are copied exactly for the owner; no guessed CNAME/A target is used.
4. After connection, test real HTTPS routing, quiz submission/lead consent/source attribution, private-route denial, periodic revalidation and cold/warm latency. **Read test evidence** exposes only the isolated fixture's event IDs, source/consent metadata and aggregate analytics; it never offers a general subscriber lead viewer.
5. **Disconnect test**, verify loss of TPX serving, then **Remove test attachment**. Cleanup checks the same fixture ownership and exact provider scope, removes only the test hostname, revokes only its temporary fixture grant and unpublishes only its test snapshots. Synthetic records and ownership/audit tombstones are retained for traceability. No production subscribers or billing grants are deleted or revoked.
6. Restore `TPX_CUSTOM_DOMAIN_AUTOMATION=false` and clear/expire the mutation deadline, then redeploy Preview. Confirm provider absence, unchanged apex/wildcard site and disabled status.

## DNS restoration

Never edit/delete the apex, wildcard, existing A/AAAA, mail or unrelated TXT records. If an explicit `tpx-test` CNAME/A override was added for this test, remove only that new explicit record afterward so the existing wildcard applies again. Remove only this test's `_tpx-verify.tpx-test` TXT value and any exact Vercel ownership TXT value added for this hostname; preserve unrelated values at shared record names. If no explicit website override was needed, removing the exact Vercel project attachment may restore the existing wildcard website without any website DNS change. Verify the Callista landing-page title/response again before declaring restoration complete.

## Validation status

Regression tests cover certificate failure/timeout/SSRF, lease expiry and recovery, scoped read-only revalidation, transfer/missing-attachment rejection, retry cooldown, disconnect races, foreign-assignment cleanup rejection, GCP credential cache boundaries, Firestore snapshot isolation, original tenant routing and token/authentication protections. Production build and controlled live validation are required before completion. This report does not claim DNS, TLS, live routing, attribution, latency or cleanup acceptance until recorded from the live cycle.

References: [Node TLS verification and SNI](https://nodejs.org/api/tls.html), [Vercel domain verification](https://vercel.com/docs/rest-api/projects/verify-project-domain), [Vercel short-lived integration tokens](https://vercel.com/docs/integrations/create-integration/short-lived-access-tokens).

## Controlled live validation — December 5, 2026

- Preview implementation commit `898566f`; authenticated operator health confirmed real short-lived token renewal and cache reuse, with mutations disabled initially.
- The owner added the workspace TXT challenge. Live Google DNS returned an unquoted TXT string, exposing a parser assumption in the previous adapter. Commit `bb4fb21` accepts both the actual unquoted representation and quoted chunks, retaining exact record-name, character/size and workspace-bound hash checks. The live-response regression and 168 targeted backend tests passed; the production build passed.
- The explicitly authorized short test window attached only `tpx-test.callistadigital.com` to project `travelprox`, branch `preview/multi-tenant-foundation`. Provider readback confirmed `verified: true`, the correct project and branch, and no redirect or custom environment. TPX confirmed workspace TXT ownership.
- The provider reports `dnsConfigured: false`; TPX remains `verification_required`, `effectiveConnected: false`, with TLS not yet checked. Existing wildcard DNS alone is insufficient. The exact rank-1 provider CNAME recommendation is `tpx-test.callistadigital.com` → `ab40e298d4b954cb.vercel-dns-017.com.`. The owner must add only this explicit subdomain CNAME, retaining the apex, wildcard and all other records. Do not add the alternative A recommendations alongside the CNAME.
- Domain automation is disabled and the mutation deadline expired again for this DNS handoff. The specific Preview attachment remains temporarily in place for the authorized test. No DNS records were edited by the agent.
- Pending the CNAME: TLS readiness, public site/quiz/lead/attribution validation, cold/warm latency measurements, live revalidation, disconnect, attachment removal and restored wildcard behavior. Do not report these as passed yet. After successful testing remove the exact temporary attachment and ask the owner to delete only the new `tpx-test` CNAME and test TXT value.

## Completed controlled live cycle

The owner added the exact CNAME. A new short Preview-only mutation window was deployed; the test then passed ownership, provider/project/branch, DNS and real hostname certificate verification. TPX reached `connected`, `effectiveConnected: true`, `tlsReady: true`. HTTPS loaded the isolated published site, and its quiz button navigated to the correct quiz on the same custom hostname.

- Browser anonymous quiz submission returned its result and recorded no lead. The native Smart Marketing Link redirected on the same host with `utm_source=CD2B Gold campaign`. A second browser submission with synthetic contact data and explicit contact consent succeeded. Authenticated fixture evidence confirmed two submissions, exactly one lead, campaign attribution, `contactConsent: true` and `marketingConsent: false`.
- Forced read-only provider revalidation repeated TXT, provider, DNS and TLS checks successfully, refreshed the lease, and preserved the connected state.
- Credential-free requests to `/dashboard/account/`, `/super-admin/`, `/login/`, `/api/admin` and `/api/billing` returned 404 `Website unavailable.`. A foreign publication ID and platform-blog request returned 404 `publication-unavailable`; spoofed forwarding/workspace headers served only the test public shell, never dashboard content.
- Measured HTTPS root requests: initial fresh-client request 1,212 ms (routing 385.2 ms), then 518 ms (309.8 ms) and 571 ms (314.0 ms). Responses were `no-store, private`. These are observed network/connection and repeat-request measurements, not a guaranteed isolated Vercel function cold start. The runtime instance was already exercised by the browser. Credential reuse and per-transaction read deduplication avoid repeat authentication and duplicate database reads while preserving per-request transactional isolation. No tenant content cache was introduced.
- Application disconnect reached revision 6 and `effectiveConnected: false`; reloading the live quiz immediately returned `Website unavailable.` before provider removal. Scoped cleanup returned `{removed:true}`. Independent provider lookup confirmed the exact TPX project attachment is absent. Fixture publications now return 404, and the temporary fixture grant is revoked by the guarded cleanup.
- After attachment removal, the exact test hostname again returned HTTP 200 and the original `Callista Digital | Websites, Apps & Digital Tools` landing page. The apex returned the same original site. The agent changed no DNS records, apex assignments, wildcard assignments or other websites.
- Automation was set back to `false` and its mutation window expired, followed by a Preview redeployment. The owner should remove only the temporary explicit `tpx-test` CNAME and the test `_tpx-verify.tpx-test` TXT value, preserving all preexisting wildcard/apex/mail/unrelated records. The existing wildcard then supplies DNS again. No additional DNS verification record was required by Vercel.

Final limitations: provider checks are traffic-driven every five minutes, with a hard ten-minute routing lease, bounded failures and retry backoff; this is not a wall-clock background scheduler. Live transfer and certificate-expiry simulation were not performed against the real domain; regression tests cover those failures. No paid scheduler, new functions, billing changes, production deployment or CD3 work was introduced. Full launch enablement remains separately controlled.
