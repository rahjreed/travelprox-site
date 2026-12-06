# CD3 — Subscriber domain interface

Built on the CD2B Preview baseline `df4ce7d`, on `preview/multi-tenant-foundation`. Production, billing, recording, organization WIP and unrelated websites are unchanged. Domain automation remains disabled.

## Reused functionality and branding review

The existing custom-domain registry, workspace/publication bindings, transactional membership checks, TXT challenge hashing, Vercel integration token renewal, read-only provider verification, TLS probe, short provider leases, traffic-driven revalidation, public renderer, quiz/lead attribution and private-route rejection remain authoritative. No extra API function was added: routing still fits the existing twelve-function budget.

`server/public-marketing.js` already masks the saved white-label preference with effective membership eligibility. The existing published renderer hides `Powered by Travel Pro X` only when that masked value is true. Business Class and First Class include the permission; Economy retains the credit, including immediately after a downgrade without deleting website data. CD3 reuses the branding checkbox in Brand Studio and displays the actual published branding state; it does not rebuild that system.

## Subscriber page

`/dashboard/business/domains/` is linked from Brand Studio. It uses existing authenticated member initialization and premium navy/gold dashboard styles, with responsive cards, accessible field labels, status announcements and explicit disconnect confirmations. Existing platform publication URLs remain visible and unchanged. A website must be published before reserving a destination. No domain action publishes drafts or grants membership/XP.

Subscribers can reserve a TPX name; eligible owners can reserve a custom hostname, generate/rotate a TXT challenge, copy its exact value, verify ownership, inspect provider DNS/SSL readiness, refresh status and disconnect. Ownership-only checks use the trusted DNS resolver while provider automation is disabled. Subsequent provider checks are read-only when writes are disabled: no attach, reassignment, POST verification, DNS mutation or removal is performed. Exact website DNS targets appear only from provider responses; the page never invents a universal A record/CNAME or asks for nameserver replacement. A TXT secret is shown only in the issuance response/in-memory page, not persisted in browser storage or returned by later reads. Existing verification values remain necessary for revalidation while connected.

Disconnect immediately revokes TPX serving and retains ownership tombstones. It does not delete a site's data, original platform URL or provider/DNS records. The page discloses that provider attachment cleanup may need support. Changing an already reserved name also requires a controlled support workflow; CD3 does not silently free names that could still receive visitors.

## Personalized subdomain registry and isolation

Website-capable active memberships (Economy, Business Class and First Class, including eligible existing complimentary grants) can reserve one `name.travelprox.com` address. Launch has no website capability. Names are normalized to lowercase, limited to 3–40 ASCII letters/numbers/hyphens beginning with a letter, and reject reserved infrastructure labels, nested labels, Unicode/punycode and URL syntax.

Subscriber claims reuse `customDomains/{sha256(hostname)}` with `kind: subscriber`, the immutable owner/workspace/publication binding and workspace audits. `workspaces/{workspaceId}/domains/subscriber` is independent of the existing custom-domain primary pointer, so both addresses can coexist. Concurrent reservations are atomic and idempotent; disconnected names cannot be taken by other tenants. The external custom-domain claim API still rejects all TPX platform names.

Choosing a TPX name proves entitlement to the reserved namespace entry, not DNS or hosting readiness. A reservation stays `pending` until a read-only provider check confirms the exact project, Preview branch, hostname, DNS and TLS. Only that trusted result creates a short routing lease. The shared router and public API then recheck ownership, current membership, publication and pointer within the operation's transaction. TPX-owned names reuse provider/TLS revalidation without requiring a subscriber to add TXT records to TPX DNS. Unverified, expired, disconnected, unpublished and ineligible names fail closed; private platform routes remain inaccessible on these hosts.

## Existing infrastructure and remaining activation approval

Read-only Vercel inspection confirmed that `*.travelprox.com` already belongs to the `travelprox` project **with no Preview branch binding**, so it currently targets production. Only `preview.travelprox.com` is explicitly assigned to this Preview branch. CD3 does not move or modify the wildcard, apex or any domain assignment, and it does not change DNS.

Therefore personalized names can be reserved/tested through the Preview interface, but **are not live subscriber websites yet**. The page clearly shows this pending state. Typing an unactivated name into a browser may still reach the existing production wildcard behavior. A later explicit approval is required to attach a disposable exact TPX hostname to this Preview branch for a live personalized-host test, or to design/activate production wildcard routing at launch. Do not move the production wildcard merely to test Preview. New external custom domains likewise await approved provider activation while domain automation remains disabled.

No additional Vercel scopes, API credentials, infrastructure purchases or environment variables are required for CD3. Existing integration configuration and Preview scope checks apply. No secret credentials are exposed to the subscriber or browser. Existing Firestore default-deny rules continue to prohibit direct client writes to the registry.

## Validation

Targeted tests cover namespace validation, atomic duplicate claims, membership/publication requirements, exact provider scope and TLS rejection, routing/tenant isolation, downgrade branding, reserved tombstones, disconnect races, TPX-owned provider revalidation, authenticated origin/field validation, ownership-only verification with automation disabled and a real adapter proving missing names cannot be attached in read-only mode. Existing custom-domain, public routing, TLS/revalidation, integration authentication and backend protection suites remain included. Build verification checks public-shell asset isolation and the twelve-function budget. Preview browser verification results are recorded after deployment.

The final targeted backend run passed **177 tests**, and the public build/isolation/function-budget check passed separately (**178 total**). Production builds passed with only the existing Prompterson large-chunk warning. A domain-specific authenticated page path also allows expired memberships to inspect and disconnect their domains without unlocking other paid tools; its backend regression passes.

Authenticated Preview browser checks loaded the founder's real published-site and membership-derived branding state, without changing it. Reserved TPX label `preview` and custom hostname `travelprox.com` were both rejected with visible, friendly server errors; refresh returned the unchanged unreserved state. A 390 × 844 phone-sized viewport rendered the navy/gold cards, inputs and buttons without horizontal overflow (DOM content width equaled viewport content width). The viewport override was reset. No valid subscriber name was chosen for the founder, no provider assignment was made, no TXT value was generated for a real customer hostname and no account/billing/branding data was changed during these UI checks. Positive reservation/verification/disconnect and tenant-isolation flows are covered by the targeted server tests; live subscriber-host activation remains intentionally pending the explicit approval described above.
