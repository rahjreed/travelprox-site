# RC5 — Isolated local capacity acceptance

Date: 2026-12-13. Status: **local harness implemented and assessed; full local capacity acceptance FAILED. Hosted capacity remains UNVERIFIED and hosted load testing SUSPENDED**.

The owner suspended hosted concurrency acceptance following Vercel's published load-testing restrictions. Both hosted workload CLIs now throw before accepting a destination. No automated workload is sent to Vercel, hosted Firebase or Stripe. No plan, firewall, production configuration or subscriber data is changed. Prior RC1/LR3B/RC3/RC4 evidence remains historical evidence, not rewritten as local results. Pre-existing RC1 report edits and deleted evidence are excluded from this checkpoint.

## Test boundary and original targets

The test serves the **existing optimized `dist` build**, with no frontend rebuild or dev server. It hashes all 207 files before/after and fetches the actual quiz shell, CSS and JavaScript. It invokes the existing public, member, workspace and leads handlers through a loopback HTTP server. Production handlers, membership policies, identity verifier and datastore retry logic are not changed.

| Target | Local workload |
| --- | --- |
| 100 simultaneous public visitors | 100 protocol-level sessions ramp over 50 seconds and remain active for at least 120 seconds, with four publication reads per visitor and one view event each. A separate **100-request simultaneous public-read burst** occurs during the active cohorts. Server in-flight public-read count must reach at least 100. |
| 20 lead submissions/minute | Twenty unique consented synthetic leads, spaced three seconds apart within one 60-second window during cohort overlap. Each is submitted twice concurrently with the same event ID. Receipts must match and only twenty leads may persist. One changed-payload reuse must return 409. |
| 10 simultaneous authenticated creators | Ten actual Auth Emulator password identities, locally verified through emulator email codes. Ten sessions overlap the public cohort for two minutes; each performs five private state reads and five revisioned progress saves. Their final owner markers and revision 5 must remain isolated. |
| Response time and errors | Record per-request complete latency, queue time for native HTTP reads, p50/p95/max, expected policy denials separately, and unexpected error rate. Provisional engineering target: p95 ≤5 seconds for visitor, burst, creator, lead, replay and view groups; zero unexpected errors. This is not a contractual SLA. |
| Data integrity and isolation | Compare 61 protected synthetic records and publication IDs/content before/after. Require 100 views, twenty leads/submissions, 120 unique marketing events, no leads in other nine workspaces and unchanged build hash. Ten foreign workspace reads and ten foreign writes must be denied; client rules separately allow ten own-profile reads and deny ten foreign reads/writes each. |

These are protocol-level sessions and real emulator transactions, not browser rendering, 100 video streams, large draft uploads or ten rich editor UIs. The scripts are fetched, not executed. Actual iOS Safari/Android Chrome checks remain **Pending**. Production JWT cryptography, Google OAuth, email delivery, Stripe billing, regional networking, hosted quotas, Vercel execution limits and hosted capacity are not measured.

The native public HTTP driver is capped at 1,000 requests and the JSON workload helper at 2,000 requests. A five-minute measurement deadline, bounded handler draining, connection cleanup and emulator shutdown contain the run. The final audit waits for a quiescent application; it still runs when a workload job fails. Expected 403/409 policy responses are separated from unexpected errors.

## Isolation and toolchain

Run `npm run test:capacity:local`. The launcher explicitly selects **`demo-tpx-capacity`**, Auth `127.0.0.1:9097`, Firestore `127.0.0.1:8087`, and a separate root-level `firebase.capacity.json`. The normal `firebase.json` and security rules remain unchanged. The emulator UI is disabled. The application server uses an ephemeral loopback port. External fetches, redirects and non-allowlisted ports fail closed; the workload has no hosted-origin argument. Native HTTP requests also use a fixed loopback origin.

The launcher removes inherited Firebase/Google/Vercel/Stripe settings and uses an empty workspace-local Firebase CLI configuration directory. It cannot reuse a logged-in operator's credentials. Server datastore operations use the emulator's local owner identity; direct client-rules checks use the emulator-issued user tokens. Unsigned Auth Emulator tokens are accepted only by this test adapter after demo audience/issuer checks and a live **local** account lookup. The application's normal production identity verifier is unchanged. Billing/domain/OIDC integrations are not invoked; unexpected external service calls are rejected rather than reaching a provider.

Prerequisites are installed only in ignored `artifacts/capacity-tools`:

1. Firebase CLI **15.39.0**: `npm install --prefix artifacts/capacity-tools --save-exact firebase-tools@15.39.0` (use the system CA store where required; never disable TLS verification).
2. Java **Temurin 21.0.13.1+2 JRE**, official Adoptium download verified against its published SHA-256, extracted beneath `artifacts/capacity-tools/java`. Java on PATH also works. The launcher adds the exact Node executable directory and portable Java only to its child environment.
3. Firestore Emulator **1.22.0**, downloaded by Firebase CLI into the workspace-local emulator cache. Downloads of test-tool artifacts are separate from workload traffic.

No production credentials or real customer data is imported. Emulator data is disposable/in-memory and stops with the CLI. Test tokens, passwords and email action codes are never included in committed evidence. No paid service is provisioned. Java 21 is supported by the pinned CLI; its warning about a future CLI 16 Java 25 requirement is not an instruction to upgrade this run.

## Emulator compatibility and database-edition limitation

The test adapter rewrites both REST URL resources **and commit/cursor resource names** to the demo project. Foreign resource names are rejected. Firestore Emulator 1.22.0 throws `Unmapped JavaType: BYTE_STRING` for transactional GET query parameters; the local adapter uses equivalent `batchGet` body transactions and preserves the exact transaction ID. It does not drop transactional consistency or replace Firestore with an in-memory mock. Other application REST encoding, retry bounds and handler logic are reused.

The first complete run used the emulator's default **Standard** edition. Its public read burst and creator activity ran, but lead commits failed with `INVALID_ARGUMENT: Nested arrays are not allowed`. The existing application stores answer pairs as nested arrays. Firebase documents that Standard edition rejects nested array elements while Enterprise edition supports them. [Supported data types](https://firebase.google.com/docs/firestore/manage-data/data-types). This is an edition/schema compatibility finding, not an error to convert into a retry or suppress.

The next local run selects **Enterprise edition only inside the emulator configuration**; this is a free local feature, not a hosted edition upgrade or a change to any plan. [Emulator edition selection](https://firebase.google.com/docs/emulator-suite/connect_firestore). The hosted database's edition has not been inspected by this isolated task. A local Enterprise-mode pass cannot establish Standard-mode compatibility or prove any hosted edition's throughput. If Standard is intended for release, the nested-array schema requires separate compatible storage work and preservation verification before that release.

The failed [Standard baseline](evidence/rc5-local-standard-baseline-2026-12-13.json) is retained. Startup-only rules-location, child Node path and REST adapter issues were corrected before an accepted workload; local setup failures are not provider failures. No prior acceptance records were reopened or cleaned up to prepare the run.

## Results and remaining blockers

Three isolation/adapter tests passed, including loopback rejection, exact demo resource mapping with transaction preservation, rejection of foreign resources/tokens, and immediate refusal of both hosted CLI entry points. All **8 focused adapter/visitor-harness tests passed** after the final corrections. After preserving the newer remote commits, the final integrated regression also passed **486 tests, no failures/skips**. These passing tests verify infrastructure and isolation, not a successful capacity outcome. The local capacity CLI correctly exits **1** when acceptance fails. No emulator/application listener remained on the dedicated emulator ports after shutdown.

### Final local measurement

Run: **2026-12-13 16:50:51–16:54:37 UTC** (11:50–11:54 AM Eastern). Machine: **Windows x64, Node 24.22.1, Intel Core i5-6300U, four logical CPUs, 8 GiB RAM**, emulator JVM capped at 1 GiB. Firestore Emulator 1.22.0 **local Enterprise mode**, Auth Emulator from Firebase CLI 15.39.0. No hosted database edition or plan was changed.

| Check | Actual result | Acceptance interpretation |
| --- | --- | --- |
| Public sessions | Peak **100**, all-session hold **122.861 s**, all 400 scheduled reads completed without unexpected HTTP results | Session-count/hold criteria passed locally. |
| Concurrent public HTTP reads | **100** observed simultaneously at the server, all 100 burst responses 200; peak total API concurrency **113** | Simultaneous-read count passed locally; latency criterion failed. |
| Authenticated creators | Peak **10**, all-session hold **129.712 s**, 50 state reads and 50 saves returned 200 | Creator count/hold/completion passed locally; final private revisions all 5 with correct owner/round markers. |
| Combined public/creator overlap | **122.861 s** | Two-minute combined hold passed locally. |
| Twenty leads/minute | The original/replay pair at event 9 each hit its **20-second client deadline**. The stream stopped after **10 unique attempts**; the remaining ten were not issued | **Failed to complete the 20/minute scenario.** This does not measure a maximum throughput of ten/minute. |
| Duplicate handling | **9 completed original/replay pairs** returned equal receipts. The tenth pair timed out, but the final store had exactly **10 unique leads / 10 submission events**, not twenty leads | Persisted data contains no duplicate from those attempts. Full twenty-replay and changed-payload-conflict checks were not reached in this run. |
| Integrity and preservation | Quiescent audit; **61 protected records equal**, all 20 publication projections/links retained, build hash unchanged; analytics **100 views / 10 submissions / 10 leads**, **110 unique events** | Existing synthetic subscriber/content preservation passed. The aggregate full-scenario integrity criterion remains false because expected 20 leads / 120 events were not reached; no data corruption is inferred from that missing workload. |
| Subscriber isolation | Ten foreign API reads and ten writes denied; client rules denied ten foreign reads and ten writes, allowed ten own reads. No leads in the other nine workspaces | All performed isolation checks passed locally. |
| Unexpected errors | **2 / 1,280 measured workload requests = 0.15625%**; both were client deadlines, not expected policy denials | Zero-unexpected-error criterion failed. The timed-out lead persisted before the quiescent audit, illustrating an ambiguous client outcome. |
| External traffic and cleanup | No application fetch attempted a non-loopback destination; handler/read counters zero at audit, no measurement-deadline overrun reported, emulators stopped | Isolation and cleanup boundary passed. Tool installation/downloads were separate preparation traffic. |

Measured full-request times include the 20-second client deadline where it fired:

| Workload | Requests | p50 | p95 | Maximum | Unexpected |
| --- | ---: | ---: | ---: | ---: | ---: |
| Static optimized build assets | 500 | 8 ms | 22 ms | 258 ms | 0 |
| Scheduled public reads | 400 | 418 ms | 6,468 ms | 10,264 ms | 0 |
| Simultaneous public-read burst | 100 | 16,435 ms | 17,326 ms | 17,366 ms | 0 |
| Creator state reads/saves | 100 | 2,494 ms | 17,439 ms | 18,234 ms | 0 |
| Public view writes | 100 | 219 ms | 460 ms | 960 ms | 0 |
| Original lead attempts | 10 | 2,873 ms | 20,014 ms | 20,014 ms | 1 |
| Duplicate replay attempts | 10 | 3,151 ms | 20,015 ms | 20,015 ms | 1 |

The five-second provisional p95 criterion was not met for scheduled/burst reads, creator activity or leads/replays. This is a measurement on this laptop/emulator/REST bridge, not a hosted performance estimate. Transaction lock timeouts and retry pressure were observed in the local baseline runs; no production performance fix or policy change is part of this checkpoint.

[Final complete report](evidence/rc5-local-capacity-2026-12-13.json) · [earlier Enterprise baseline](evidence/rc5-local-enterprise-initial-2026-12-13.json) · [Standard baseline](evidence/rc5-local-standard-baseline-2026-12-13.json) · [source/toolchain provenance](evidence/rc5-provenance-2026-12-13.json).

The frozen build has **207 files**, SHA-256 **`7ee94a4e19cc402b54d15dc4b617af31c8fd87e2c32155316b17cbb3fade6764`**. Application baseline in the measured report is `e1c72ca06f2a8839c29c0a4a259913cf0fbe9893`; the harness was local work at measurement time, with its source hashes retained in provenance. Thirteen newer remote UI/login/build-shell commits were subsequently fast-forwarded and preserved through `7558e89524475574f7809de93dd515adfddb4cd3`. They do not change the tested handlers or the five fetched quiz assets. The existing `dist` was not rebuilt, and no capacity result is claimed for those newer desktop/login UIs. Final Preview deployment metadata, if verified, indicates a build/deployment only—not hosted load acceptance.

### Required blockers

1. **Local acceptance remains failed:** complete twenty lead submissions/minute, all duplicate/conflict checks, zero unexpected errors and the provisional latency criterion while both cohorts are active. Investigate transaction locking, handler/read patterns and emulator limitations before another targeted local run. Do not hide request deadlines or remove replay concurrency to obtain a pass.
2. **Edition/schema compatibility:** verify the intended release datastore edition separately. If it is Standard, the current nested-answer-array writes need an authorized compatible representation and preservation verification. The local Enterprise run does not justify a cloud edition upgrade.
3. **Hosted capacity remains unverified by design:** formal hosted load testing is suspended under the owner's policy direction. Do not resume it, create firewall bypasses or upgrade a plan as a follow-up to this report.
4. Required physical-device checks, actual quota/alert delivery evidence, recovery rehearsal and independently approved production release boundaries remain open in RC2/LR2. No completed provider acceptance or CD4 fixture was repeated.

Hosted capacity remains **UNVERIFIED**, with hosted load testing **SUSPENDED**. Do not resume the former firewall-bypass or hosted concurrency workflow. Local results cannot authorize production launch, alter service-plan restrictions or replace quota/alert verification. Required device, recovery/restore and separately approved production-release work remain open. Database edition/schema compatibility is an explicit release gate. Any local unexpected errors, failed integrity checks or missed throughput/latency criteria remain blockers rather than optional polish.
