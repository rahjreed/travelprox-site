# Phase 3B native upgrade quote correction

Based on `1c89914`, confined to sandbox billing and the existing preview branch.

## Exact reproduced rejection

`confirmNativeChange` compared `hash(await previewMoney(stripe,q))` with `hash(q.money)` using `JSON.stringify` without canonicalizing object keys. Fresh invoice normalization inserted `amountDue,total,currency,...`; Firestore returns map fields sorted by key, including nested line maps. Retrieval therefore changed the serialized bytes even when every financial value was identical. The invoice hash rejected the request before transaction reservation or any Stripe mutation. The in-memory fixture used `structuredClone` and concealed this behavior.

The new isolated regression failed on the uncorrected `1c89914` with `billing-quote-changed` at that exact comparison after a production encode/decode round trip with sorted wire maps. It passes after correction. Firebase documents sorted map keys in its [data type reference](https://firebase.google.com/docs/firestore/manage-data/data-types).

The complete invoice hash also treated descriptions and line ordering as financial changes. The subscription fingerprint included unrelated latest-invoice/payment-method references and incidental automatic-tax response state. The prior recurring trial preview correction alone could not solve these comparisons.

## Correction and preserved protections

- Canonical recursive map serialization and a sorted multiset of meaningful financial invoice lines. Comparison retains currency, amount due, total, prorated charges/credits, line amounts, Prices, quantities, proration flags and nonzero line service periods. It ignores descriptions, generated IDs/metadata, line order and zero-cost informational line timestamps. Selected trial renewal Price/start validation remains enforced.
- Explicit stable subscription terms retain identity bindings, status, item/Price/quantity, billing periods, trial expiry, cancellation, schedule, pending state, discounts, tax configuration, collection method and pause terms. Current payment-method references and unrelated latest-invoice IDs are verified by the existing ownership/billing paths rather than used as consent terms.
- Sanitized rejection diagnostics distinguish quote-version, subscription, invoice-financial-terms and operation-reservation checks. They log only check names and changed field names, never values, identities, tokens or credentials.
- New validation version requires old unexecuted quotes to refresh. Existing executing/submitted operation retries retain their original idempotency/mutation arguments.
- Refresh quote is available within the Account modal flow after expiry or material mismatch. It fetches a new server quote, displays new terms and resets consent. No automatic financial retry with changed terms.
- Ownership, explicit confirmation, leases, durable operation receipts, signed webhook synchronization, verified entitlement activation, original trial preservation and one-time celebration remain intact. No XP is awarded; lifetime grants and Super Admin are protected. No subscription creation or raw card handling was added.

## Files changed

- `server/billing-native.js`: stable comparison, normalized quantities, versioned validation and field-name diagnostics.
- `public/member/native-billing.js`: in-modal refresh and renewed confirmation.
- `tests/billing-native.test.js`: Firestore reproduction, realistic trial/paid responses, material-change rejections, competing reservation and authenticated API handler flow.
- `tests/native-billing-browser.mjs`: synthetic stale-quote/refresh/renewed-consent fixture.
- This report.

## Targeted verification

76 tests pass with `node --test tests/billing-native.test.js tests/billing-portal.test.js tests/billing-sync.test.js tests/billing.test.js`. New coverage includes Business-to-First trial upgrades, paid upgrades, changing preview IDs/descriptions/metadata and informational timestamps, reversed line order, Firestore map ordering, original trial expiry, single verified celebration, no XP changes, replay safety and meaningful financial/subscription changes. The API handler test exercises authentication rejection, explicit consent, quote storage/retrieval, confirmation, mutation, entitlement synchronization and receipt consumption using injected identity/Stripe fixtures; it is not a real Firebase/Stripe end-to-end run.

`npm run build` passes (1677 modules); the existing Prompterson bundle-size warning remains. At 375px, the browser fixture verified mismatch recovery, changed terms, unchecked renewed consent, zero mutations before renewed consent, one submission afterwards and no horizontal overflow.

## Remaining live acceptance

A real authenticated disposable sandbox subscriber still needs to confirm a native upgrade from the deployed TPX modal, then verify the target class/limits, unchanged trial end (if trialing), and one celebration. No direct Stripe subscription update is claimed as proof of that flow. No real customer was mutated during this correction. The accessible authenticated preview session is the protected founder account, which must not be used as the financial test fixture.

No additional Stripe permissions or webhook configuration are introduced beyond Phase 3B. Tax configuration remains unchanged. Nothing is merged to production and live billing remains disabled.
