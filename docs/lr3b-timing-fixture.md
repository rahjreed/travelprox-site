# LR3B isolated provider-backed timing fixture

This is a controlled-time acceptance tool, not a subscriber enrollment route. It uses new real Stripe sandbox objects in Callista Digital, never a live key or an existing subscriber. It does not create a Firebase identity, write a workspace grant, alter global server time or accept caller-supplied provider IDs/prices/timestamps.

**Completed December 12, 2026.** Renewal failure, unchanged 72-hour grace deadline, exact boundary/expiry, same-invoice recovery and effective-date downgrade passed against real sandbox records. See [the acceptance report](launch-readiness-lr3b.md) and [retained evidence](evidence/lr3b-timing-2026-12-12.json). The disposable subscription and schedule are canceled and the fixture access window is disabled. Do not rerun initialization or reopen it as an active subscriber fixture.

The POST-only `/api/billing?timing=lr3b` route requires `VERCEL_ENV=preview`, the exact `preview/multi-tenant-foundation` branch, an unexpired `TPX_LR3B_TIMING_EXPIRES_AT`, and a separate sensitive `TPX_LR3B_TIMING_SECRET`. It shares the existing billing function to stay within the free hosting function limit. Its singleton state/lease and sanitized observations are confined to `_lr3bTiming/provider-v1`. Existing CD4/health diagnostic flags and subscriber collections are untouched. Provider metadata uses `tpx_app=travel-pro-x-lr3b-timing`, so ordinary TPX webhook reconciliation ignores these objects. The real subscriber webhook acceptance remains documented separately in LR3B.

Only initialize can create a run. The server reserves a durable run UUID before Stripe calls, uses bounded idempotent keys for creation/mutations, serializes requests with a five-minute lease, checks the exact sandbox account and verifies ownership/test-mode/customer/clock bindings before mutations. Partial setup older than 20 hours requires review rather than risking a duplicate after Stripe prunes keys. The one run cannot be reset/replaced through the API. Close cancels its subscription without proration/invoicing and retains evidence instead of deleting objects.

The fixture starts its own clock 35 days before creation, pays a real Business invoice using Stripe's successful test Visa, then advances through renewal with the documented charge-decline test method. It retrieves actual subscription, invoice, payment, charge and first failure-event evidence. The same `subscriptionAccess`, `renewalGraceEvidence`, `withRenewalGrace`, `effectiveEntitlements` and `scheduleDowngrade` functions used by ordinary billing evaluate access/limits and write the real downgrade schedule. No mock provider response, out-of-band invoice payment marker, backdated event, fabricated prior payment or global `Date.now` override is used.

The fixture's read-only entitlement projection is ephemeral and explicitly separate from an actual Firebase workspace/publication. It checks the application serving entitlement gate at the clock's time and at first failure, deadline minus one millisecond, exact deadline and deadline plus one millisecond. Those boundary assertions are **controlled-time application acceptance backed by real provider evidence**, not observation of 72 real hours or a browser subscriber running on simulated time. It does not close active-to-active browser isolation or independently re-prove publication preservation.

## Operator sequence

Use the ignored `.env.lr3b-timing.local` credential file. Do not paste or commit its contents. On this Windows environment, Node's `--use-system-ca` preserves certificate verification using the system trust store.

```
node --use-system-ca scripts/lr3b-timing.mjs https://preview.travelprox.com initialize
node --use-system-ca scripts/lr3b-timing.mjs https://preview.travelprox.com status
```

Run these actions in order, retrieving `status` after each until the clock is ready and the expected provider state has settled:

| Action | Required result before proceeding |
| --- | --- |
| `initialize` | New clock/customer/subscription, paid Business initial invoice, active access with five slots |
| `fail-renewal` | Advance to renewal plus two hours; open attempted `subscription_cycle` invoice, prior paid period, real failure evidence and 72-hour grace |
| `align-clock` | When a historical clock predates Stripe's wall-time failure event, advance it to server time plus 60 seconds, strictly before the next renewal. This changes neither the event nor server time; recheck status after settling. |
| `retry-failure` | Real declined retry; first failure and original deadline unchanged |
| `expire-grace` | Clock after original 72-hour deadline, inactive fixture entitlement; boundary snapshots active immediately before, inactive exactly at/after deadline |
| `recover` | Pay the same renewal invoice with the fixture's successful test method; paid invoice, same subscription active, grace cleared and Business limits restored |
| `schedule-downgrade` | Real two-phase Business → Economy schedule at current period end, no proration; current access still Business |
| `apply-downgrade` | Advance past phase boundary/finalization; same subscription Economy, paid renewal, active access and two slots |
| `close` | Fixture subscription canceled, no new invoice/proration, evidence retained |

The runner saves sanitized per-action evidence under ignored `artifacts/lr3b-timing-*.json`. Pending clock responses are intermediate states, not passes. Do not loop failed mutations or rerun unrelated regression suites to disguise missing provider evidence. Record the exact provider denial if the deployed restricted key lacks a required capability. Expire the fixture access window after acceptance/cleanup and verify the final disabled deployment.

Historical first-execution blocker: Stripe request `req_avg8TC9b1JYCUW` required Test Clocks Write on Travel Pro X Preview Billing. The fixture also needs Payment Methods Write, Invoices Write, Charges Read and Events Read. These changes were subsequently saved only after explicit owner confirmation. The retained run UUID is `7a3d6c25-0449-41cb-9b1a-9445a5025895`. A partial setup older than 20 hours intentionally requires review.

Continuation: after the owner explicitly approved saving the exact five changes, Stripe confirmed API key saved. For this aged, empty reservation, use `review-initialization` once before `initialize`. It lists clocks with a completeness check, retains the same run UUID, adopts one matching ready/test-mode clock at the original frozen time if a create response was lost, or permits a fresh bounded initialization only when no matching clock exists. It refuses recorded customers/subscriptions/clocks, truncated listings and ambiguous/live/changed-time matches. The review receipt retains the original reservation time. No subscriber record is cleared or reset.

## Validation

Targeted tests exercise fixture authentication/expiry, caller-ID/time denial, wrong-account rejection, foreign-customer nonmutation, concurrent-lease exclusion and exact-boundary entitlement evaluation. Existing grace/native tests cover the two shared-helper extractions. Actual Stripe execution and final object IDs/results belong in `launch-readiness-lr3b.md`, separately from these simulated tests.
