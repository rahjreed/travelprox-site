# Travel Pro X development report — November 29, 2026

Repository: `rahjreed/travelprox-site`. Branch: `preview/multi-tenant-foundation`. Starting commit: `9c32b7d44d850c6522a85242266f7a88fe2acaba`.

Tested application commit: `06d4a5e39fb88dfd8305507750b68863d81a4f21`. [Exact tested preview](https://travelprox-p7sa6gl02-roger-reeds-projects.vercel.app/) — Vercel READY, Vite, preview target, build approximately 11 seconds. Later documentation-only changes do not alter this tested application artifact.

## Outcome

Real keyless Google Cloud authentication and Firestore connectivity are verified. The preview backend now provisions personal accounts atomically, enforces server-side entitlements and tenant ownership, stores private leads, and prepares Private Jet organization subscriptions and reassignable Economy seats. The approved page structure and visual styles are preserved. The requested Affiliate & Partnership Requests footer link points to `hello@callistadigital.com`.

## Authentication audit and fixes

The original backend read only `VERCEL_OIDC_TOKEN`, assumed Vercel deployment protection in a comment, and accepted a missing-document read as its sole connectivity test. Vercel reports SSO, password and IP deployment protection disabled. The disabled original diagnostic returned 404.

The implementation now resolves Vercel OIDC using the official request-context helper, exchanges it at Google STS, and impersonates the specified service account for 600 seconds with datastore scope. Project, pool, provider and service account are fixed to the supplied development configuration. All customer routes enforce the preview environment. No permanent Google credentials were generated and no IAM permissions were broadened.

The diagnostic requires a long random bearer credential, constant-time comparison, explicit opt-in and an expiry. Its environment variables are scoped to the requested preview branch. Credentials stay out of source, query strings, response bodies and test evidence. An active `.gitignore` was added because the repository previously contained only `_gitignore`; local credentials, dependencies and build/test artifacts are excluded. Dependency installation reports zero known vulnerabilities at installation time.

Firebase identity is independent from cloud workload identity. Customer APIs validate RS256 signatures, the exact development-project issuer and audience, required time claims and allowed sign-in providers. A live Firebase account lookup checks current verification, disabled status and revocation time. The browser cannot submit a UID, role, paid plan or entitlement in account provisioning requests.

## Implemented behavior

- Personal accounts: deterministic workspace identity; four-document atomic creation; transaction retries on conflicts; repeat requests preserve existing memberships and grants; inconsistent partial records return a repair error. Signup never activates paid access.
- Entitlements: server-managed known plan, active status, finite expiry and recognized grant source. Pending, revoked, expired and malformed grants deny access. Launch does not grant the Economy lead dashboard.
- Private leads: paid, owner-scoped create/read APIs. Tenant identity is checked in the same transaction as the data operation. A second user or organization admin cannot read another person's leads.
- Organizations: one initial organization per owner, pending centralized subscription, 50/100-seat pricing, branding field, organization roles, seat records and audit events. Larger/custom organizations are reserved for a future trusted workflow.
- Seats: active funded subscription and owner/admin authority required. Numbered slots and a transactional assigned-seat count enforce capacity. Reassignment revokes the previous grant immediately. Existing independent paid memberships are preserved through a conflict response. Inactive organization roles are not silently restored as administrators by assigning a seat.
- Private Jet includes Economy features, as confirmed by the user. Both the server grant checks and display catalog record that decision. There is one organization subscription and no teammate payment collection.
- Account checkpoint: verified users automatically provision/load their workspace using a fresh Firebase ID token. The page distinguishes a pending membership from active access and collects no payment.

## Validation evidence

`npm test`: **31 passing tests**. Coverage includes concurrent/idempotent creation, partial-record rollback, inactive membership preservation, cross-tenant denial, JWT cryptography and issuer/audience/expiry checks, disabled/revoked/unverified users, entitlement expiry, private leads, seat capacity, non-admin denial, reassignment/revocation, protection of independent subscriptions, Economy-only organization grants and Firestore transaction retry behavior.

`npm run build`: passed for the main site and Mr. Prompterson. Vercel also completed the backend batch preview build successfully. The existing Mr. Prompterson bundle-size warning remains. No recording source files were modified. A physical camera/microphone recording regression session was not performed.

Live development tests returned:

| Check | Result |
| --- | --- |
| Vercel OIDC → Google STS → service account impersonation | Passed |
| Firestore reserved probe create, read-back and delete | 200; cleanup confirmed |
| Concurrent real Firestore account provisioning | Exactly one creation; identical workspace IDs |
| Signup entitlements | Pending; no paid access |
| Authorized private lead create/read | Passed using synthetic diagnostic identities |
| Cross-tenant private access | Rejected |
| Pending organization seat assignment and non-admin assignment | Rejected |
| Seat reassignment and previous recipient revocation | Passed |
| Synthetic Firestore records | Removed in final cleanup |
| Customer APIs without identity or with forged JWTs | 401 |
| Direct unauthenticated Firestore read/write | 403 |
| Direct Firestore forged bearer | 401 |
| Real signed, unverified Firebase account calling account API | 403, `email-verification-required` |
| Unverified Firebase identity calling Firestore | 403 |
| Temporary Firebase test account | Deleted successfully; no verification email sent |

Sanitized machine-readable results are written to `artifacts/connectivity.json` by `scripts/check-preview.mjs`. That file deliberately contains no credentials or Firebase test-account identity. The script must be run against an exact preview hostname and requires an ignored local diagnostic credential. The current diagnostic expires automatically.

Browser inspection confirmed the original navy/gold design, individual prices, Private Jet prices and partnership mail link. The signed-out account checkpoint rendered correctly with authentication controls disabled and no captured browser console errors. A Vercel error/fatal runtime-log query for the tested deployment returned no matching logs.

## Deliberate boundaries and remaining verification

This is a preview foundation, not production enrollment. No production merge, production deployment, Firestore rule publication or change to No Time to Share occurred. The existing demo dashboard remains a demo. Central branding has a storage field; shared funnel definitions have a documented organization boundary. Branding administration, shared-funnel distribution, organization roster/invitation UI, billing webhooks and the Super Admin dashboard are future implementation work.

Promotion, complimentary and affiliate grant sources are represented in the server authorization model. Redemption, affiliate accounting and administrator grant issuance are not publicly exposed. Future mutation workflows require trusted authorization, uniqueness/event records and audit events; browser selections cannot activate them.

After the live tests, the authenticated Google Cloud console was available for a read-only review. The following configuration was inspected directly; all edit panels were canceled without saving:

| Configuration | Observed value |
| --- | --- |
| Pool / provider | `travel-pro-x-vercel` / `vercel-preview`, both enabled |
| Issuer | `https://oidc.vercel.com/roger-reeds-projects` |
| Allowed audience | `https://vercel.com/roger-reeds-projects` |
| Attribute mapping | `google.subject = assertion.sub` |
| Provider condition | `assertion.sub == 'owner:roger-reeds-projects:project:travelprox:environment:preview'` |
| Connected service account principal | The same exact preview subject |
| Direct impersonation grant | Workload Identity User on the backend service account; no inheritance |
| Backend project role | Cloud Datastore User; one listed role; no IAM condition |
| Other visible access to the service account | Inherited Firebase Admin SDK service-agent Service Account Token Creator and project Owner (Legacy) grants |
| Backend service account key inventory | No rows; service account list also reports No keys |

The trust condition covers this Vercel project's preview environment, including its preview branches; it is not restricted to one Git branch. Temporary diagnostic environment variables are separately scoped to the requested branch. This review covers the configured pool/provider, backend account, visible project role and impersonation grants. It is not a historical key-use or organization-wide permissions audit. No IAM changes or keys were created.

A positive real-user verified-email/Google sign-in → browser provisioning session remains unverified. The positive provisioning/lead tests use synthetic identities inside the authenticated diagnostic, and cryptographic identity acceptance is covered with local signed test tokens. A real signed unverified Firebase token was tested live and rejected correctly. No Java/Firestore emulator is installed on this host; emulator-based published-rules tests were not run. Direct live unauthorized-rule checks passed, and the deployed rules were not changed.

See [database and endpoint architecture](multi-tenant-foundation.md) and [keyless configuration and operational checks](keyless-backend.md) for implementation details and remaining trust-policy review requirements.
