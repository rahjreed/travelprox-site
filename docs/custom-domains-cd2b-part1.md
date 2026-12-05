# CD2B Part 1 — secure custom hostname routing

Baseline: `07a66bc`, with CD1 registry, CD2A provider adapter and founder-verified CD2A-Auth installation. Private Jet remains paused. This assignment makes no domain attachment, DNS, billing, integration, token, dashboard or production changes.

## Architecture and reused functionality

- Root `middleware.js` uses Vercel's Node routing middleware on all paths, before cache lookup. Platform hosts continue through existing routes. A customer host gets only `/` or `/p/` (public site), `/q/` (quiz), `/go/` (Smart Marketing Link), `/api/public` and an exact public-asset allowlist. All other paths and unsupported methods return a generic 404 before a database lookup.
- Registry resolution reuses CD1's connected-domain guard. The normalized hostname must have a connected claim, verified ownership, a current provider lease for the exact TPX project/team/Preview branch, the current workspace pointer, an active eligible Business Class or First Class owner and that owner's published site. CD2A's `provider_verified` state alone cannot activate routing. Nothing in Part 1 creates or promotes a claim to `connected`.
- `resolveConnectedCustomDomainTx` exposes the existing validation within a caller's transaction. `/api/public` wraps public publication reads, quiz submissions, analytics writes and link resolution in that guard. Every publication read, including link targets, must match the hostname's owner and workspace. Disconnects, downgrades, expiry and unpublishing are rechecked on subsequent API requests; a previously loaded page grants no continuing access.
- An empty publication ID on a customer host resolves only to its registered published site. Explicit site/quiz IDs may select only existing publications in that same workspace. Platform `/p/?id=…`, `/q/?id=…`, `/go/…` and existing attribution/consent/idempotency behavior remain available under their existing rules. The public website loader uses the server-resolved ID for site-view attribution.
- Public customer HTML is generated from existing approved publication/quiz/link pages. Only their explicit public scripts/styles are copied to `/domain-assets/`; no private dashboard HTML, member bootstrap, auth or payment scripts are exposed there. Generic public shells have no embedded subscriber data. Existing platform publication files remain in place.

## Host trust and cache controls

The authority is the incoming `Host` accepted by Vercel, checked against the URL authority where present. Do not deploy behind another reverse proxy that changes those semantics without separately reviewing the trust boundary. Forwarded, X-Forwarded-Host, original-host and caller-supplied TPX routing headers and hostname/workspace query parameters cannot select a tenant. Multiple/malformed hosts, ports on customer hosts, IPs and reserved/private suffixes fail closed. Hostnames are canonicalized using the existing normalizer.

Platform passthrough is limited to `travelprox.com`, `www.travelprox.com`, `preview.travelprox.com` and exact Vercel-supplied `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL` values under `.vercel.app`. No arbitrary `*.vercel.app` passthrough exists. Localhost passthrough is development-only. No Time to Share's independent project is changed.

All customer responses set `Cache-Control: private, no-store`, `CDN-Cache-Control: no-store`, `Vercel-CDN-Cache-Control: no-store` and `Vary: Host`. The public API sets explicit no-store controls as well. There is no persistent hostname/publication response cache, no query-derived tenant mapping and no cache shared between workspaces. Request-scoped transaction data is never retained across visitors.

## Configuration and deployment

No new credentials, permissions, callback URL or domain-related configuration is required. Existing scope variables and Vercel system variables must continue to identify the Preview project/team/branch. Keep `TPX_CUSTOM_DOMAIN_AUTOMATION=false` (or absent). Routing is read-only and does not use the Vercel integration's credentials or token endpoint.

`@vercel/functions` supplies the documented middleware `next` and `rewrite` helpers. Vercel's deployment validator confirmed that Node routing middleware counts toward the Hobby plan's twelve-function limit. To stay within it, the existing read-only public blog handler is consolidated into `/api/public?resource=blog`; a repository `vercel.json` rewrite preserves `/api/blog` and its query parameters. Customer hosts cannot use either blog entry point. There are eleven API functions plus the routing middleware. No project-level Dashboard routing rules are created. Only a Preview branch deployment is authorized.

## Validation and limitations

Targeted tests cover valid tenant rendering and quiz/link destinations, Host spoofing, malformed/unknown hosts, blocked private routes and encoded variants, cross-workspace claim/publication/pointer tampering, provider-scope mismatch and lease expiry, membership downgrade/expiry/revocation, publication removal, independent API enforcement, source/lead attribution and duplicate event handling. Authentication/token-renewal regressions and existing domain tests are run separately. Build checks verify public shell assets and preservation of platform publication entrypoints. Provider/connected-domain records in tests are in-memory synthetic fixtures, never live Firestore records.

Local validation: **108 targeted checks passed**, production build passed (existing Prompterson bundle-size warning only), dependency audit found zero vulnerabilities. Commands:

```text
node --test tests/domain-routing.test.js tests/custom-domains.test.js tests/vercel-integration.test.js
node --test --test-name-pattern="website|publication|published|tenant|lifetime|lead|signed Firebase" tests/backend.test.js
node --test --test-name-pattern="blog|article" tests/backend.test.js
npm run build
node --test tests/domain-routing-build.mjs
```

Part 1 does not prove a real external domain can serve a site: no real domain is attached and no DNS or SSL readiness checks are performed. Existing claims will remain unavailable unless a trusted workflow has established CD1's complete connected state. Part 2 must implement controlled disposable-host acceptance, SSL readiness and periodic provider revalidation before live routing is enabled operationally. Do not manually mark claims connected to bypass those gates.

Each customer asset request currently revalidates the registry and membership, favoring immediate revocation over cache performance. Measure cold-start/GCP/Firestore latency during Part 2. Database outages fail closed; middleware returns a generic 404, while API upstream failures retain existing sanitized service errors. No claim-release/transfer recovery, certificate workflow, production activation or additional customer UI is implemented.

Manual steps for Part 1: none. Leave the verified integration and automation setting unchanged. Before Part 2, authorize a controlled disposable hostname and separately review attachment, DNS and certificate operations.

References: [Vercel routing middleware](https://vercel.com/docs/routing-middleware), [framework-independent middleware setup](https://vercel.com/docs/routing-middleware/getting-started).
