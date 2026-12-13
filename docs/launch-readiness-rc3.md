# RC3 — Preview public-write workload and monitoring readiness

> Current direction (2026-12-13): completed results below are retained as historical evidence. Hosted workload testing is suspended; both hosted load CLIs refuse execution. [RC5](launch-readiness-rc5.md) records separate local emulator capacity work without implying hosted capacity acceptance.

Date: 2026-12-12 (America/Indianapolis). Status: **bounded provider-backed writes passed; concurrency, quota headroom and operator alert delivery remain open**. This checkpoint does not authorize launch or any production change.

## Scope and targets

Roger Reed owns launch monitoring and incident response, with AI-assisted technical troubleshooting. The initial organic-marketing readiness targets are **100 visitors/minute, 20 lead submissions/minute and 100 simultaneously active users**. Expansion is gradual. A visitor can issue multiple requests; a 100-request API read burst is a limited concurrency probe, not 100 authenticated browsers or sustained user sessions.

LR3B required acceptance and RC1 desktop billing/3DS evidence are reused. RC2 physical iPhone Safari and Android Chrome checks remain **Pending**. No subscriber, billing, domain or publication acceptance is repeated. Pre-existing local RC1 report edits and evidence deletion remain isolated and excluded from this task's commits; the immutable baseline links in RC2 remain authoritative.

## Isolated workload design

The existing `/api/public` function has an optional credential-protected `workload=rc3` dispatch. It requires Preview, the exact development branch, a server-only secret and a short expiry. Unknown or unauthorized workload requests fail before database connection. It adds no function, provider subscription, Firebase identity or Stripe object. Normal public-write limits and all membership policies are unchanged.

All shared `readPublication`, `recordMarketing` and durable budget operations are mapped beneath `_rc3PublicWrite/provider-v1/scopes/data/`. Two synthetic users/workspaces/quiz publications and fixture-only complimentary grants exist only within that namespace. They are not real account provisioning or billing acceptance. Fixed names, `example.invalid` contact data, consent and allowlisted IDs prevent real contact payloads or arbitrary paths. Existing subscriber collections are never mutation targets. The root control document caps event attempts at **160**, cannot reset/reinitialize, and closes irreversibly; status remains readable until credential expiry. Evidence is retained, not deleted.

The runner performs one initialization, one 100-concurrent-request public-read burst, a 100-view window at concurrency four, a 32-submission limit probe at concurrency two, duplicate/conflicting retries, another synthetic workspace control, readback and closure. It makes no automatic HTTP retries. A provider 503 in the view phase stops further workload; partial evidence and closure are retained. The submission probe tests the existing 30/network/publication/minute limit, not a proposed change to the 20/minute launch target. Window crossing is reported as inconclusive, never silently rerun. Fixture reservation transactions add overhead; timings are not a production capacity SLA. This does not test regional failover, distributed networks, real browsers, authentication concurrency or subscriber workloads.

## Monitoring added and verification plan

`tpx.public-write` structured logs record action, fixture flag, HTTP status, bounded error code, request duration, recognized trusted ingress, transaction attempts/retries, logical read/query calls and queued write attempts. They exclude addresses/hashes, names/emails, event IDs, answers, paths, bearer tokens and document contents. Retry counts reflect transaction callback re-entry; logical reads can include Firestore's per-attempt cached reads, and queued writes include aborted attempts. These are diagnostic operation counts, not billed usage. Logger failure cannot alter a public response. Normal POSTs and fixture reads are observed; ordinary GET traffic is outside these application summaries.

One fixture request supplies the reserved probe address `192.0.2.123` in `x-vercel-forwarded-for`; only the boolean `ingressProbeOverridden` is logged. A true result with recognized ingress verifies that the caller's probe did not become the trusted network. No actual address is retained. Runtime logs must be read back from the exact Preview deployment and compared with HTTP/readback evidence before claiming monitoring delivery.

The Vercel project currently has **no configured log drain** (read-only connector inspection). The observability schema was available, but the connector's legacy metrics query returned HTTP 400 `bad_request`; this is a query/access gap, not evidence of zero traffic or unavailable metrics on the plan. The team detail response did not expose billing/plan or quota fields, so the current plan and quota headroom were not reverified. No paid monitoring, drain, cron, external notification destination or infrastructure was enabled.

## Actual provider-backed results

Workload application commit `337a44c578583c069eb1288228533cc2312f0034`, pushed/remote-verified and served by READY Preview `dpl_Gq8cXEMJ5PjxRf4qMEAjy8GysdUC` (`travelprox-7p6dx1vjw-roger-reeds-projects.vercel.app`, alias `preview.travelprox.com`). All sampled runtime records report **iad1**, Node.js 24. The run used actual regional Firestore transactions in `travel-pro-x-dev`, not an in-memory substitute. Local date remained December 12; evidence timestamps are December 13 UTC.

| Check | Provider/HTTP/readback result | Interpretation |
| --- | --- | --- |
| Unauthorized access | 401 before connection; zero transaction/read/write counters | Guard passed. |
| 100-request read burst | Client `fetch failed`; only seven successful public-read responses retained, plus control requests. Eight records in the selected runtime interval, all 200, include one status read. No provider 503 is established by this partial probe. | **Inconclusive**, not 100 active users passed or an established application capacity defect. No automatic repetition. |
| Independent view window | **100/100 HTTP 200**, 100 persisted views and budget total 100 in UTC minute 29952227; **38.165 seconds**, concurrency four; client p95 **2.719 s** | Meets 100 view events/minute for this bounded fixture, not full website/browser throughput. |
| Lead window | **30 HTTP 200, then two 429** in one UTC minute 29952228; exactly 30 persisted leads and budget total 30; client p95 **1.789 s** across the 32-attempt probe | Exceeds 20 lead submissions/minute target for this fixture and verifies the unchanged 30/network limit. Expected 429s are deliberate saturation evidence, not organic error rate. |
| Retry and consent | Original event replay 200; changed source for that ID 409; 30 leads remain, all owner A with contact consent true and marketing consent false | No extra lead on replay/conflict/denial. |
| Independent fixture tenant | One control lead attributed only to owner B; its stats are 0 views / 1 submission / 1 lead | Workload stayed scoped. This supplements, not repeats/replaces, LR3B real-subscriber isolation. |
| Trusted ingress | Spoofed reserved probe header produced `trustedIngress:true` and `ingressProbeOverridden:true` in exact-deployment log | Actual Vercel ingress overrode the supplied probe; no raw address/hash was recorded. |
| Monitoring delivery | 100 matching view summaries: all 200, server p95 **1.928 s**, 115 transaction retries. 36 submit summaries include successes, expected 429s/conflicts and the closed-write denial; **15 retries**, server p95 **1.395 s** | Application logs are observable; delivered operator alerts are still unverified. Significant retry overhead must not be hidden. |
| Closure | **135/160 event attempts**, close 200, durable closed state true, subsequent event 409 | Fixture stays closed across deployments. Records retained; no reset or deletion. |

[Partial read-burst evidence](evidence/rc3-read-burst-partial-2026-12-12.json) · [write workload and readbacks](evidence/rc3-public-workload-2026-12-12.json) · [exact-deployment provider logs and aggregates](evidence/rc3-provider-runtime-2026-12-12.json). The write runner resumed only after an independent status read proved zero previous event attempts and no analytics/leads; initialization/read burst were not repeated. Its client-error handling now retains each failed request and awaits the whole burst before any continuation/closure.

The first status implementation still capped event enumeration at 81 after the event-attempt cap was raised to 160. Thus the earlier 81-event sample is **truncated**, not a complete event count. The cap+1 correction was pushed at `0033dc6b7af727fc5d3fe660bbd2f536ceae7d52` and its READY Preview `dpl_4wyB8S9JVeb9D9MFmN3GMFMEGKRJ` verified. [Final read-only closed-fixture evidence](evidence/rc3-closed-fixture-2026-12-12.json) enumerates **130 unique events / 30 leads for A**, **1 event / 1 lead for B**, unchanged 135 attempts and durable closure. Denied submission IDs are absent; consent/owner fields match; the normal public route returns **404 publication-unavailable** for the fixture ID. No load was repeated. Synthetic namespace mapping and explicit control paths kept subscriber profiles, grants, analytics, publications, lead data and billing outside mutation scope. This is preservation by enforced scope, not a whole-database before/after checksum.

After that readback, only the branch-scoped Preview fixture expiry was set into the past for the final deployment. Its original deployed copies are still constrained by durable closure and their original short expiry; the final deployment must return 404 before accessing the fixture. The server-only secret remains scoped to Preview, never committed or printed. No subscriber or provider acceptance fixture was reopened. Existing physical-device results remain Pending.

## Required gaps and supplemental work

Required for launch: repeatable sustained/concurrent-user evidence for the agreed 100 active-user scope using a reliable harness; actual Firestore/Vercel quota headroom and commercial plan verification; a safe delivered operator alert/coverage test for application, payments, database and outages. Owner assignment and event-rate targets are now resolved. The observed write rates do not establish those missing results. There is no observed provider 503 at this bounded write target, and no scaling redesign is justified solely by retries in this instrumented run.

[RC4 public-visitor follow-up](launch-readiness-rc4.md) corrects harness pooling/error retention and adds paced sessions. Its provider attempt is blocked by Vercel Security Checkpoint 403s; no 100-active-visitor pass is claimed. RC3's completed write results and closed fixture remain intact.

RC2 essential physical-device rows remain **Pending**. Backup/restore rehearsal, customer-owned-domain acceptance if offered, production boundaries and release approval remain separate required LR2/CD4 gates. Larger distributed campaigns, sharded counters, longer retention and enhanced dashboards are later improvements when evidence requires them. LR3B supplemental cases remain supplemental; completed provider billing/auth acceptance and closed CD4 fixtures were not reopened.

## Verification

Prepared fixture guards, namespace isolation, preserved external sentinel, consent, duplicate/conflict handling, limits, durable cap, irreversible closure and safe telemetry passed **5 new targeted tests**. Full regression before first deployment: **478 passed**. Build passed after rerunning outside the filesystem restriction that prevented esbuild from reading configuration; existing Prompterson chunk warning remains. Built-output checks: **3 passed**.

Preparation commit `3e94af4a76ff2e41c613563357972aee52f78fc2` was pushed and its READY Preview `dpl_4CMW7Fjk26fFKfSL24R5xZYJeKoo` verified. The first network attempt was sandbox-blocked before initialization. Authorized provider preflight then returned 401: object spread in the observation wrapper omitted the native request's inherited headers. Exact deployment logs confirmed **zero transactions, reads or writes**. The fix copies method/headers/body/query/url explicitly; its regression uses inherited header accessors. [Preflight evidence](evidence/rc3-credential-preflight-2026-12-12.json) is retained separately. No fixture initialization or load occurred during that failed preflight. Full regression after the header fix: **478 passed**. The status-list cap correction requires targeted fixture verification, not repeat billing or load tests.

See [monitoring and incident guide](preview-monitoring-and-incidents.md). Required gaps and future scaling improvements are kept separate there. No production deployment, live billing, DNS or paid infrastructure changes.
