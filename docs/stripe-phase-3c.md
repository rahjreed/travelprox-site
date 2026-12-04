# Stripe Phase 3C — Embedded enrollment and renewal payment methods

Built on `378155f`, confined to Callista Digital sandbox and Vercel Preview on `preview/multi-tenant-foundation`.

## Delivered functionality

The authenticated enrollment checkpoint presents all four flight classes, their regular monthly prices ($7/$19/$39/$59), included tools/quiz capacities and the existing seven-day trial in TPX navy-and-gold cards. It mounts Stripe Embedded Checkout when configured. Stripe collects and authenticates payment information; TPX supplies only the server-selected Price, quantity and trial policy. The first-payment date shown in the TPX summary is explicitly estimated for completing checkout that day; Stripe confirms the actual trial end when the subscription starts. The recurring monthly price and cancellation terms remain visible.

Embedded Checkout uses the installed SDK/API's `ui_mode: embedded_page`, fixed server `return_url`, `redirect_on_completion: if_required` and Callista Digital branding. Loading, secure-form-ready, completion/verification and failure messages are separate. The hosted fallback is explicit. Switching from an open embedded session expires and verifies expiry of that session before reserving a hosted one. Concurrent completion blocks another Checkout. Previous ambiguous attempts retain their original idempotency arguments; the change does not silently create another trial.

The completion callback requests the existing authenticated reconciliation path. Only fresh Stripe ownership, subscription and billing verification can grant membership. Existing signed webhooks, one-time activation welcome animation and Marketing Itinerary destination are reused. Returning active subscribers continue directly to their dashboard.

Account adds **Manage payment method** when configured. It displays only the verified current method's type/brand and masked last four digits. A Stripe Payment Element and off-session SetupIntent establish the replacement. Subscribers explicitly consent to saving it for future renewals. A succeeded browser result is insufficient: TPX retrieves its own stored SetupIntent, validates its customer/workspace/operation bindings and test mode, verifies the attached PaymentMethod's customer, updates the subscription default, and freshly retrieves the default before displaying success.

Existing working methods are never detached or deleted. Schedule defaults for native downgrades/retention follow the replacement without rewriting membership phases or discounts. Unusual schedules with explicit per-phase payment overrides use the existing hosted fallback. A definitive unsupported-schedule rejection releases the native lock so that fallback stays accessible. Processing or ambiguous mutations resume the same operation.

Authentication redirects return to a fixed Account URL. The client removes SetupIntent return parameters immediately and asks the server to verify its stored operation; browser-supplied intent/method IDs are not accepted. Account and enrollment pages use no-referrer metadata.

## Security and scope

All existing preview, sandbox account, key-mode, verified Firebase identity, origin, tenant and membership protections remain. Secret API keys stay server-side. Only the public test key and scoped owner-bound Stripe client secrets are returned to authenticated clients with no-store responses; client secrets are not persisted in Firestore or intentionally logged. TPX has no raw card-entry fields. Card numbers, entered expiry and security codes go directly to Stripe-controlled components. Only verified masked metadata is rendered; expiry, billing addresses and full PaymentMethod objects are not returned to the browser by TPX.

Payment changes use durable operation records, transactional leases and stable Stripe idempotency keys. Native membership changes and payment-default mutations cannot execute concurrently. Lifetime complimentary memberships and Super Admin privileges are protected. No financial transaction awards marketing XP or changes membership limits. The once-per-subscriber retention ledger and completed full-price paid-month eligibility from `378155f` are unchanged.

No Private Jet billing, live billing, production merge, unrelated dashboard redesign or recording-engine change is included. Tax configuration remains unchanged.

## Configuration required before embedded flows can run

Only the preview branch should have:

| Variable | Requirement |
| --- | --- |
| `TPX_STRIPE_TEST_EMBEDDED` | `true` — configured during implementation |
| `STRIPE_TEST_PUBLISHABLE_KEY` | Matching **Callista Digital sandbox** `pk_test_...` key — still needs to be supplied |

Keep the existing sensitive `STRIPE_TEST_SECRET_KEY`, account/Price variables, native/sync gates and webhook secret. No new secret API key or signing secret is required. The publishable key is intentionally public; never substitute an `rk_`/`sk_` key. Do not put a secret key in client files. After adding the publishable key or changing restricted-key permissions, redeploy Preview.

The runtime fails closed when the publishable key is missing or live-mode. In that state, the existing hosted enrollment/payment fallback remains available; embedded components are not falsely advertised as enabled.

### Exact additional restricted-key permissions

- **Setup Intents Read and Write** (`setup_intent_read`, `setup_intent_write`) for creating/retrieving the customer-bound setup operation.
- **Payment Methods Read** (`payment_method_read`) for ownership checks and masked details.

Retain existing **Checkout Sessions Write** (including session expiry), **Subscriptions Write**, and **Subscription Schedules Read/Write**. Existing customer/catalog/account/invoice/retention read permissions and hosted portal permissions remain in use. No new Payment Methods Write, Payment Intents Write, invoice-write, refund, payout, transfer or card-tokenization permission is requested. SetupIntents attach their verified payment methods; TPX never attaches arbitrary browser-selected methods.

The existing signed webhook endpoint and events remain unchanged. Default replacement is completed through authenticated server verification; closing the browser after Stripe authentication leaves the old method intact until the stored setup is resumed and verified.

## Validation and remaining acceptance

Targeted billing tests cover embedded enrollment for all four tiers, seven-day trial parameters, duplicate session/customer prevention, concurrent completion versus hosted fallback, legacy idempotency recovery, failed/additional-authentication/processing SetupIntents, method ownership, verified replacement/default replay, schedule defaults, lock conflicts, activation, native class changes, cancellation, invoices, retention paid-month evidence, lifetime protection and Super Admin preservation.

Controller tests use a minimal DOM and mocked Stripe adapter to verify fare summaries, mount/completion behavior, declined setup feedback, renewed default verification and that TPX requests contain no card fields. These are not real-browser or Stripe E2E tests. Production build passes; the existing Prompterson bundle-size warning remains.

**Remaining manual acceptance:** add the matching sandbox publishable key and restricted permissions, redeploy, then use disposable verified subscribers to test real embedded checkout, declined test methods, 3DS/redirect return, SetupIntent replacement and invoice renewal defaults on desktop and mobile. Check the exact trial end, verified welcome/Itinerary flow, and unchanged retention phases. Browser control was unavailable during this run, so real iframe rendering, responsive layout and bank-authentication flows were not visually verified. No real subscriber was mutated and no live charge was created.

Relevant Stripe references: [Embedded Checkout](https://docs.stripe.com/checkout/embedded/quickstart), [SetupIntents](https://docs.stripe.com/payments/setup-intents), and [Payment Element](https://docs.stripe.com/payments/payment-element).
