# RC3 — Preview public-write workload and monitoring readiness

Date: 2026-12-12 (America/Indianapolis). Status: **fixture prepared; provider workload pending**. This checkpoint does not authorize launch or any production change.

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

The Vercel project currently has **no configured log drain** (read-only connector inspection). The observability schema was available, but the connector's legacy metrics query returned HTTP 400 `bad_request`; this is a query/access gap, not evidence of zero traffic or unavailable metrics on the plan. No paid monitoring, drain, cron, external notification destination or infrastructure was enabled.

## Verification

Prepared fixture guards, namespace isolation, preserved external sentinel, consent, duplicate/conflict handling, limits, durable cap, irreversible closure and safe telemetry passed **5 new targeted tests**. Full regression before first deployment: **478 passed**. Build passed after rerunning outside the filesystem restriction that prevented esbuild from reading configuration; existing Prompterson chunk warning remains. Built-output checks: **3 passed**.

Preparation commit `3e94af4a76ff2e41c613563357972aee52f78fc2` was pushed and its READY Preview `dpl_4CMW7Fjk26fFKfSL24R5xZYJeKoo` verified. The first network attempt was sandbox-blocked before initialization. Authorized provider preflight then returned 401: object spread in the observation wrapper omitted the native request's inherited headers. Exact deployment logs confirmed **zero transactions, reads or writes**. The fix copies method/headers/body/query/url explicitly; its regression uses inherited header accessors. [Preflight evidence](evidence/rc3-credential-preflight-2026-12-12.json) is retained separately from the pending workload. No fixture initialization or load occurred during the failed preflight. Actual provider workload evidence will be recorded after deploying the correction.

See [monitoring and incident guide](preview-monitoring-and-incidents.md). Required gaps and future scaling improvements are kept separate there. No production deployment, live billing, DNS or paid infrastructure changes.
