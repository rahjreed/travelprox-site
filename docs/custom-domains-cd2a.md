# CD2A trusted DNS and Vercel verification

**Authentication update:** CD2A-Auth replaces the original static-token setup below. Follow [the current installation and short-lived token instructions](custom-domains-cd2a-auth.md). `TPX_CUSTOM_DOMAIN_VERCEL_TOKEN` is now ignored. Domain automation remains disabled for CD2A-Auth.

CD2A extends the CD1 claim registry and the authenticated member API. An active Business Class or First Class owner with a published site can request a check of their primary claim. CD2A records verification results independently of CD1’s `connected` state. The existing published URL remains the site’s TPX URL.

## Check a claim

Use CD1’s `claim` and `challenge` operations. At the authoritative DNS provider, publish the exact TXT challenge returned by TPX at `_tpx-verify.<hostname>`. Send this request to `POST /api/member` from the Preview origin using the member’s verified bearer identity and latest claim revision.

```json
{"action":"domain","operation":"verify","hostname":"travel.example.com","revision":2}
```

Read `GET /api/member?action=domains` for the current revision, `automationEnabled`, and the claim’s `integration` status. The verification request uses a fixed HTTPS DNS resolver and accepts only an exact TXT proof at the requested record name. After that check, the server reads the Vercel project attachment, attaches the hostname explicitly to the Preview branch if absent, and requests provider verification. It obtains ranked A and CNAME recommendations from Vercel for that hostname and project. The API presents these recommendations as alternatives. For example, use a CNAME for a suitable subdomain or use the recommended A address when the DNS host requires an A record at the apex. Vercel’s `ownershipRecords` are distinct from TPX’s ownership challenge.

| Integration status | Action |
| --- | --- |
| `challenge_required` or `challenge_expired` | Issue a new TPX challenge and publish its TXT record. |
| `txt_required` | Check the exact record name and value. Wait for DNS propagation if just published. |
| `checking` | Read the current status after the in-progress check finishes. |
| `vercel_ownership_required` | Follow the returned Vercel TXT instructions. If Vercel supplied no usable TXT record, ask the project operator to inspect the verification challenge. |
| `dns_configuration_required` | Apply the returned Vercel recommendation that fits the DNS provider, wait for propagation, then verify again. |
| `provider_verified` | Vercel verified ownership and considers DNS configured. This state does not indicate a TPX route or TLS readiness. |
| `verification_failed` | Use the returned `failure` code to resolve the issue. |

For `dns-lookup-failed`, `vercel-unavailable` or `vercel-rate-limited`, retry after `nextCheckAt`. For `vercel-permission-required`, the project operator should check the token’s permissions. For `vercel-domain-conflict` or `vercel-domain-scope-mismatch`, have the operator inspect the existing Vercel assignment. `vercel-domain-rejected` and `vercel-account-action-required` require inspecting the project or account in Vercel. Provider errors return stable codes and omit raw provider responses. A stale claim revision requires a fresh GET. A check can make up to two attempts per transient read and reconciles an ambiguous provider write with a read before another user-initiated attempt. Each claim has a 90-second operation lease and a minimum 30-second cooldown. Provider rate limits can extend the cooldown. Challenge rotation preserves the cooldown.

## Preview setup

Configure these variables on the `preview/multi-tenant-foundation` branch only.

| Variable | Value or requirement |
| --- | --- |
| `TPX_CUSTOM_DOMAIN_VERCEL_TOKEN` | Sensitive, server-side Vercel integration token limited to this project and team, with **Project** and **Domain** write permissions covering project-domain reads, adds, verification and DNS configuration reads. |
| `TPX_CUSTOM_DOMAIN_PROJECT_ID` | `prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn` |
| `TPX_CUSTOM_DOMAIN_TEAM_ID` | `team_4DmeYQFJsRmDgmNg1LLsxfid` |
| `TPX_CUSTOM_DOMAIN_GIT_BRANCH` | `preview/multi-tenant-foundation` |
| `TPX_CUSTOM_DOMAIN_AUTOMATION` | Explicit `true` opt-in after credentials are installed and a disposable Preview domain is authorized. |

Vercel must expose its system environment variables so the service can check `VERCEL_ENV` and `VERCEL_GIT_COMMIT_REF`. Redeploy Preview after configuring the variables. The Vercel connector used for deployment is separate from the application runtime token. Domain automation stays disabled until the complete configuration passes the server gate.

The service only reads, adds and verifies the exact Vercel project domain, and reads the domain’s DNS recommendations. Vercel attachment creates a Preview alias, so enable automation only for controlled acceptance on a disposable hostname. DNS changes are performed by the domain owner outside TPX. Removal and reassignment, customer-facing domain controls, host routing, TLS checks and periodic revalidation are outside CD2A.

- [Vercel integration permissions](https://vercel.com/docs/integrations/create-integration/vercel-api-integrations)
- [Vercel project-domain verification](https://vercel.com/docs/rest-api/projects/verify-project-domain)
- [Vercel domain configuration](https://vercel.com/docs/rest-api/domains/get-a-domain-s-configuration)
