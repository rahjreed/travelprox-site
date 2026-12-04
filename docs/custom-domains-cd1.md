# CD1 — Custom domain backend foundation

Built on `ec7d7a0` on `preview/multi-tenant-foundation`. Private Jet remains paused: no organization files or WIP branches were changed. Individual billing, the approved interface, recording functionality and No Time to Share are unchanged.

## Existing functionality reused

- `accounts.js` already grants the `customDomain` capability to active Business Class and First Class memberships, including eligible complimentary lifetime grants. Existing verified Firebase identity, personal-workspace ownership and effective membership checks remain authoritative.
- Brand Studio already stores a desired `website.domain` preference. Saving that preference now normalizes/validates a hostname; it does **not** claim, verify, connect or route a domain.
- Website publishing already creates an explicit `published/{workspaceId}_site` snapshot and stable `/p/?id={workspaceId}_site` URL. CD1 binds claims to that existing publication. No URL, public-site renderer or routing rule was changed.
- Domain endpoints extend the existing `/api/member` function, keeping the deployment at twelve API functions. Existing Firestore rules deny direct client access to domain records; no new client write permissions were published.

## Records and ownership

`customDomains/{sha256(normalizedHostname)}` is the global unique registry. It binds the canonical hostname to an immutable owner UID, personal workspace and publication ID. `workspaces/{workspaceId}/domains/primary` references that claim. Existing single-domain settings are represented by one primary claim per workspace. Audits go to the owning workspace's `domainAudit` collection.

Transactions enforce uniqueness and revision checks. Case, IDN and trailing-dot variants resolve to the same claim. Different users cannot overwrite, rotate, disconnect or adopt another workspace's claim. Apex and explicit subdomains are separate hostnames; CD1 never claims `www` or a wildcard automatically.

Disconnected claims remain reserved, with provider metadata retained for safe future cleanup. There is no public delete/reassignment/release operation. CD2 needs an audited recovery/transfer process for disputed, abandoned or legitimately transferred domains, with fresh ownership proof and verified provider detachment. CD1 favors safe reservation over silently freeing a potentially attached hostname.

Normalization uses Node's ASCII/IDNA handling and the maintained `tldts` public suffix list. It rejects schemes, ports, credentials, paths, queries/fragments, wildcards, IPs, control/format characters, invalid labels, public suffixes, private hosting suffixes and TPX/Callista platform domains. Hostnames must also leave room for the prefixed verification TXT record within DNS length limits.

## Connection states and verification

States are `pending`, `verification_required`, `connected`, `failed` and `disconnected`.

Claiming requires an active eligible membership and an existing published site belonging to that workspace. An authenticated owner can read or disconnect their claim after losing eligibility; new claims/challenges remain restricted. Existing published URLs remain independent and usable under their existing publication/membership rules.

Issuing a challenge generates a random 256-bit value for `_tpx-verify.{hostname}`. The returned TXT value is shown only in that owner-scoped issuance response. Firestore stores a hash bound to the hostname, owner and workspace, plus a challenge ID and 24-hour expiry. Audits never contain plaintext proof values. Rotation invalidates the previous proof; stale worker responses cannot override a rotation or disconnect.

Internal CD2 adapter boundaries are implemented and tested with synthetic responses:

1. `verifyCustomDomainOwnership` accepts a **server-injected** TXT resolver, compares an exact scoped proof (including split TXT chunks), checks expiry and revisions, and records ownership. TXT proof alone leaves the domain in `verification_required`.
2. `verifyCustomDomainProvider` requires fresh ownership plus a **server-injected** provider verifier. It checks the exact hostname, workspace, publication, Vercel project, team and preview branch; domain ownership, DNS configuration and TLS must all be verified before `connected` is recorded.
3. `resolveConnectedCustomDomain` is an internal resolution helper, **not an active host route**. It requires the configured project/team/branch, a fresh provider verification lease, the current registry pointer, current tier eligibility and an owned published site. Unknown, stale, downgraded, disconnected or unpublished destinations fail closed.

CD1 supplies **no live resolver or Vercel adapter**, exposes no public verification/connect endpoint, and performs no DNS queries or changes. Only a future trusted worker can supply verification adapters. Provider verification leases last 24 hours; CD2 needs periodic revalidation before expiry. Existing TXT proofs can be rechecked on connected claims without requiring a new customer DNS value each day.

## Authenticated member API

Read: `GET /api/member?action=domains`.

Mutations use `POST /api/member`, a verified bearer identity and the fixed Preview origin. Only these fields/operations are accepted:

```json
{"action":"domain","operation":"claim","hostname":"travel.example.com"}
```

```json
{"action":"domain","operation":"challenge","hostname":"travel.example.com","revision":1}
```

```json
{"action":"domain","operation":"disconnect","hostname":"travel.example.com","revision":2}
```

Workspace IDs, owner IDs, publication IDs, ownership assertions, DNS responses, provider responses and `connected` status are never accepted from the browser. No UI controls were added or redesigned. Domain operations do not change billing grants, Super Admin records, publications or marketing XP.

## Files changed

- `server/domain-names.js`: hostname canonicalization and public-suffix/reserved-name validation.
- `server/custom-domains.js`: registry, ownership, states, challenges, internal verification boundaries and fail-closed resolution.
- `server/member.js`: normalize desired domain settings and enforce the existing custom-domain capability.
- `api/member.js`: authenticated domain read/mutations in the existing function.
- `tests/custom-domains.test.js`: focused security, state, race, compatibility and protection tests.
- `package.json` / `package-lock.json`: `tldts` and its suffix-data dependency.
- This report.

## Targeted validation

- **42 CD1 tests pass:** `node --test tests/custom-domains.test.js`.
- **18 related backend tests pass:** `node --test --test-name-pattern="(website|publication|published|tenant|lifetime|lead|signed Firebase)" tests/backend.test.js`.
- Production build passes with 1677 modules; the existing Prompterson chunk-size warning remains. Dependency installation audit reported zero vulnerabilities.

Tests cover normalization/IDN, invalid/private/platform hosts, tier gating, published-site ownership, competing claims, idempotency, cross-tenant denial, disconnected reservations, scoped/hashed proofs, rotation/expiry, TXT mismatch, missing adapters, provider/TLS/project binding, worker races, downgrade/unpublish fail-closed behavior, existing published URLs, lifetime/Super Admin/billing/XP preservation, Firestore round trips, Preview scope, origin and strict API fields. DNS and provider responses are synthetic. No actual external domain was connected or verified.

## CD2 permissions and API requirements

No Vercel credential or new environment variable is required for CD1. Do not enable domain automation yet.

For a Vercel **integration token**, request **Write permissions on both `project` and `domain`**, with access limited to the intended TPX project/team. Vercel explicitly requires both scopes for project-domain updates. For an access token, use the intended team/project scope and a principal whose role permits those operations; integration scope names are not interchangeable with personal-token resource selectors. See [Vercel integration scopes](https://vercel.com/docs/integrations/create-integration/vercel-api-integrations).

The required provider operations for CD2 are:

| Purpose | Vercel REST operation |
| --- | --- |
| Read project domain | `GET /v9/projects/{projectId}/domains/{domain}` |
| Add to the explicit project/preview branch | `POST /v10/projects/{projectId}/domains` |
| Verify provider ownership | `POST /v9/projects/{projectId}/domains/{domain}/verify` |
| Inspect DNS configuration | `GET /v6/domains/{domain}/config?projectIdOrName={projectId}` |
| Detach from this project during verified cleanup | `DELETE /v9/projects/{projectId}/domains/{domain}` |

All calls must explicitly scope `teamId`. No DNS-record write, registrar purchase/transfer, billing, deployment promotion or project-environment write permission is needed for the domain service. Vercel provisions certificates after successful DNS verification; CD2 must still verify TLS readiness. References: [project-domain verification](https://vercel.com/docs/rest-api/projects/verify-project-domain), [domain configuration](https://vercel.com/docs/rest-api/domains/get-a-domain-s-configuration), [custom domain setup](https://vercel.com/docs/domains/set-up-custom-domain).

Proposed **CD2-only** configuration (not consumed or enabled by CD1):

| Variable | Requirement |
| --- | --- |
| `TPX_CUSTOM_DOMAIN_VERCEL_TOKEN` | Sensitive server-only credential, scoped as above |
| `TPX_CUSTOM_DOMAIN_PROJECT_ID` | `prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn` for this preview project |
| `TPX_CUSTOM_DOMAIN_TEAM_ID` | `team_4DmeYQFJsRmDgmNg1LLsxfid` |
| `TPX_CUSTOM_DOMAIN_GIT_BRANCH` | `preview/multi-tenant-foundation` |
| `TPX_CUSTOM_DOMAIN_AUTOMATION` | Explicit opt-in, default disabled |

CD2 must build bounded TXT resolution, idempotent provider reconciliation, per-domain rate limits, retries/leases, periodic verification and safe cleanup. Use DNS targets and provider ownership challenges returned for the actual project/domain; do not hardcode universal A/CNAME values or change mail records/nameservers. Never force-detach a domain from another Vercel project.

Host routing must consume the verified registry and map only to the existing public-site snapshot, with host-aware caching. It must not expose private dashboard/auth/billing routes on customer domains or trust a browser-supplied workspace/publication/Host override. Unknown hosts must fail closed. Any TLS probe needs public-network/SSRF safeguards; prefer documented provider status where available. CD2 also needs controlled Preview acceptance on a disposable domain and a verified removal/reclaim process. No Time to Share migration and production activation remain separate assignments.
