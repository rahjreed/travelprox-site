# Controlled live hostname-path validation — completed December 7, 2026

Branch: `preview/multi-tenant-foundation`. Exact disposable host: `tpx-funnel-audit.travelprox.com`. Project/team: `prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn` / `team_4DmeYQFJsRmDgmNg1LLsxfid`. Preview only.

## Recovered checkpoint

The previous session stopped after commit `def46c64c83d8173935311a17fd4455317c0fbd3`, READY deployment `dpl_HasDrRxrNxMXGmvKikiVygLQWwgF`. The working tree contained only improvements to `scripts/live-funnel-probe.mjs`: persistent submission event IDs, replacement/reserve quiz checks and stronger foreign-workspace rejection checks. All were preserved in commit `089a2bceea8a689591bc6de5e3c58c2f639ec3b1`.

The saved report had passed baseline (126 assertions) and five-slot limit (24 assertions) phases. The exact provider attachment already existed on the Preview branch. Root, Greece, Africa, China and reserve were published; replacement remained a draft. Preparation, seeding, baseline submissions and capacity filling were not repeated. The four idempotent API leads and one Greece browser lead were already present.

The prior temporary window expired at `2026-12-07T16:20:54.587Z`, and both marked fixture memberships had expired. The existing Business operation renewed only the primary fixture, leaving the isolation-workspace evidence reader blocked by `membership-required`. Commit `089a2bc` fixes that bounded resume operation: one transaction validates both deterministic workspace owners, hostname markers, active complimentary grants and non-lifetime status before renewing their two-hour expiry. Only the primary fixture's plan changes. No content, publications, lead history, paid/lifetime/revoked grant or subscriber data is overwritten. A regression reproduces expiry, verifies successful evidence reading without content changes, and rejects unsafe grants without a partial write.

The reopened window was scoped only to this Preview branch and exact-host harness. General provider automation stayed false. The corrected implementation was live-tested in READY Preview deployment `dpl_DDXbjZQ7JBUyw7sCLY7Du5xVnkvw`.

The final cleanup evidence path also returns its bounded completion timestamp and founder guard before attempting a revoked fixture membership read. Verified Super Admin/origin/scope/lease checks still run first. Regression coverage confirms completion evidence remains readable after cleanup without reactivating either fixture.

## Live hostname and path checks

The complete machine-readable report is [live-hostname-path-probe.json](live-hostname-path-probe.json). Assertions include HTTP status, no-store headers, content, stable IDs and retry equality; these are assertion counts, not distinct test cases or browser certifications.

| Phase | Requests | Passed assertions | Result |
| --- | ---: | ---: | --- |
| Baseline, previous session | 58 | 126 | Four independent website/quiz pairs, platform parity, idempotent submissions, private/unknown routes and foreign-workspace denials |
| Publishing limit, previous session | 12 | 24 | Five publications serve; sixth website and quiz denied |
| Swap | 12 | 22 | Greece replaced atomically; retired Greece platform publications also denied |
| Economy downgrade | 10 | 20 | Root and replacement serve; excess paths/quiz routes return 404 |
| Root unpublished | 9 | 17 | Root website/quiz and platform root denied; Greece, Africa and China remain available |
| China unpublished | 8 | 16 | China website/quiz denied; root, Greece and Africa still available |
| Restored | 25 | 61 | Original titles, questions and stable publication IDs restored; standalone quiz still available |
| Application disconnected | 8 | 16 | All four website/quiz pairs immediately 404 before removing provider attachment |
| Cleaned | 9 | 10 | Original wildcard landing page restored; all eight tracked platform publications denied |
| **Total** | **151** | **312** | **All phases passed** |

Both swap directions separately returned `swapVerified: true` and `retryVerified: true` through the authenticated operator UI. Business restoration returned five active publications; Economy returned two. The replacement website rendered in the browser and its quiz button navigated to the same host's `/replacement/quiz`, showing the independent replacement quiz. Restored China rendered its own branding and destination content.

Forced read-only provider revalidation passed at `2026-12-07T19:05:05.052Z`: connected revision 2, `effectiveConnected: true`, `vercelVerified: true`, `dnsConfigured: true`, `tlsReady: true`. No DNS record or certificate was manually configured. HTTPS probes used Windows system CA trust with TLS verification enabled.

## Firestore, consent and isolation

Primary workspace: `individual-93568810c62ab0bc265ac1e35f147dfb55e1dd6c5a83658cffb1b18979190970`.
Isolation workspace: `individual-ce955041b7d78914308b5c899c39f86bd0c4275618208a08a39debe848db78b9`.

Before cleanup, the deployed evidence reader confirmed exactly five leads and five submissions: Root/Greece/Africa/China live campaigns plus Greece browser audit. Every lead retained its server-derived funnel ID, entry path, publication revision, two answers, `contactConsent: true` and `marketingConsent: false`. The isolation workspace retained zero leads. Founder Super Admin, entitlement and test-billing hashes matched the original baseline. No additional submissions were created during continuation.

## Automated tests and build

`npm test`: **418 passed, zero failures** after the resume fix. `npm run build`: passed; existing large Mr. Prompterson chunk warning only. `node --test tests/domain-routing-build.mjs tests/integration-build.mjs`: **2 passed** against the fresh build. Thus **420 automated tests/checks**, reported separately from the 312 live assertions.

The first local build was denied directory access by the sandbox; the authorized unsandboxed build passed. The first deployment API call rejected literal `target: preview`; the corrected API request omitted the optional target and its returned deployment target was null (Preview). Neither failed attempt changed production or disabled protections.

## Cleanup and final safeguards

Application disconnect returned revision 3, `effectiveConnected: false`. All tracked host paths failed closed before provider removal. Vercel's exact domain action then removed only `tpx-funnel-audit.travelprox.com`; the connector did not expose a domain-removal tool. Bounded cleanup independently verified provider absence and returned:

```json
{"providerAttachmentAbsent":true,"fixtureMembershipsRevoked":true,"fixturePublicationsRemoved":true,"protectedFounderRecordsUnchanged":true,"cleanedAt":"2026-12-07T19:09:44.726Z"}
```

Drafts, snapshots, five synthetic leads, receipts, migration records and the disconnected claim remain as audit evidence. Existing subscriber content was preserved. The exact host now returns the original `Travel Pro X | Independent Travel Marketing Technology` landing page via the unchanged wildcard.

`TPX_LIVE_FUNNEL_AUDIT_UNTIL` was explicitly expired to `2000-01-01T00:00:00.000Z` before the final Preview deployment. The earlier subscriber audit, funnel validation and provider-mutation windows remain expired; `TPX_CUSTOM_DOMAIN_AUTOMATION` remains false. Only read-only evidence and bounded cleanup remain available. Completed fixtures cannot be prepared again.

The five original domain assignments retain their project, branches, redirects, verification and timestamps. Wildcard `updatedAt` remains `1789939759011`; apex still redirects to www. Production remains deployment `dpl_JYXoeAiXnHW6hTdMVaJWjq77NZYq`, commit `bc57e7056063b7e78bfa65bc8a85a28da6563f01`. No production, DNS, wildcard, billing, Coconut Escape or Mr. Prompterson source changes were made.

## Limits

This completes the controlled live TPX hostname/path gate on Preview. General activation, production migration and broad domain rollout still require their own release. Customer-owned live hostname parity remains regression-tested rather than repeated with another attachment. This continuation did not repeat signup/sign-in, original browser submission, physical-device testing or external video playback. Recorded route timings are samples, not a load test or latency guarantee; some shell responses reported Vercel HIT despite private/no-store headers, so the report does not claim every shell response was a MISS. Mutation checks demonstrated immediate path denial/restoration without relaxing authorization or adding tenant caching.

Across the complete report, sampled `tpx-route` durations ranged from 368.7ms to 5431.5ms. Vercel cache headers reported 70 MISS, 47 HIT and 34 absent values across 151 requests. Performance remains a separate production launch consideration.
