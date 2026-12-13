# RC4 — Reliable 100-public-visitor acceptance

Date: 2026-12-12 (America/Indianapolis). Status: **harness and read-only fixture prepared; provider run pending**.

The owner confirmed public visitors for this checkpoint. Signed-in creator concurrency is outside this acceptance. RC3's 100 views/minute and 20+ leads/minute evidence is reused, without repeating writes. RC2 real iPhone Safari and Android Chrome checks remain **Pending**. No production changes, subscriber mutations, live billing or paid infrastructure are authorized or performed.

## Model and acceptance criteria

Run **100 protocol-level visitor sessions**, all active for at least **120 seconds**, with four public quiz reads per session at offsets 0/40/80/120 seconds. Each visitor first fetches the real Preview `/q/` shell, two stylesheets and both quiz modules. The shared publication reader uses the retained synthetic RC3 quiz. The shell's JavaScript is fetched, not executed: this is HTTP visitor workload evidence, not 100 browser-rendering instances, authentication, accessibility or device acceptance. Think time is part of an active visitor session; it does not mean 100 simultaneous in-flight HTTP requests.

The harness uses Node's native HTTPS client with a persistent pool capped at **20 sockets**, **20-second whole-request deadlines including queue time**, a **1 MB response cap**, **950 total HTTP requests maximum**, and **zero HTTP retries**. Planned requests: 500 static resources, 400 publication reads and two preservation snapshots = **902**. No POST, payment, lead or analytics request is generated. TLS verification remains enabled using the system CA store; redirects are not followed. Only the exact Preview alias or this project's immutable Preview hostname is allowed.

Candidate criteria: all 100 visitors complete all four reads, 100-session overlap lasts at least 119.9 seconds (timing tolerance), no unexpected HTTP response/client failure, and publication-read p95 at most **5 seconds including pool queueing**. That latency threshold is an engineering acceptance criterion for this candidate, not a contractual service guarantee. Every request retains status, bytes, queue/total latency, safe transport error code and provider request ID; each reader response validates quiz content and echoed user/round. Provider timestamps and exact-deployment logs corroborate actual requests independently of client session bookkeeping.

## Harness correction and preservation

The RC3 burst opened 100 fetch operations without an explicit connection pool, then aborted collection on the first rejected promise. Its partial artifact omitted the underlying error code; it does not establish why that client failed. RC4 addresses both weaknesses without claiming a proven root cause: bounded keep-alive transport, queue-inclusive deadlines, complete body draining, per-request error retention, no hidden retries, `allSettled` worker draining, and explicit session lifecycle/overlap measurements. Request concurrency and active-session concurrency are reported separately.

`/api/public?workload=rc4` has its own server-only credential and short expiry, exact Preview branch guard and GET-only dispatch. It reads `_rc3PublicWrite/provider-v1` only if the original fixture is still closed at its accepted 135 event attempts. It cannot seed/reinitialize or reopen RC3, and shared readers receive a transaction interface with no write methods. The snapshot route enumerates the same retained synthetic records before/after; deep equality is required. RC3 authorization/expiry, subscriber routes and membership policies stay unchanged. No new Firebase identity or billing object is needed.

The synthetic credential does not impersonate a subscriber. Logs use `tpx.public-visitor-load`, with safe numeric virtual-user/round identifiers, status, duration and operation counts. No network addresses, contacts, answers, tokens or real subscriber document contents are emitted. Credentials stay out of Git and evidence. Pre-existing local RC1 report edits/deleted evidence remain untouched and excluded from these commits.

## Validation and pending provider evidence

Four focused tests passed: environment/branch/expiry/method/query guards and read-only preservation; a real local HTTP server proving socket bounds, queued requests, full-body draining, transport errors and the request cap; sustained worker overlap and failure draining; and expired HTTP dispatch with zero database connections. Full regression: **482 passed, no failures/skips**. Build passed after rerunning outside the filesystem restriction that blocked esbuild's configuration read; the existing Prompterson chunk-size warning remains. Built-output checks: **3 passed**. These isolated/local checks are separate from pending provider-backed results.

Run once against the verified exact-commit Preview alias, retain the complete result even on failure, inspect provider logs by round, compare the before/after snapshot and disable only the RC4 branch-scoped expiry afterward. Do not rerun completed RC3 write acceptance, LR3B provider flows, closed CD4 fixtures or physical-device checks.

Quota headroom, delivered operator alerts, recovery rehearsal and separately approved production readiness remain independent launch gates. Larger cohorts, signed-in creator concurrency and distributed regional load remain separate scope, not an implied pass from this run.
