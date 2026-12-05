# CD2A-Auth: private Vercel installation authentication

This extends CD2A at `519f600`. Domain ownership and workspace checks remain in place. Individual billing, memberships, Super Admin roles, publishing URLs and Private Jet are unchanged. Authentication can be installed independently of domain automation. No new API function is added: installation, status and callback reuse `/api/admin`.

## Exact Redirect URL

Enter this exact, query-free value in the existing private connectable integration's **Redirect URL** field:

`https://preview.travelprox.com/api/admin`

The actual private-dashboard callback was observed as `...?action=vercel-callback?code=<redacted>&...`. The dashboard appends a new `?` rather than merging into an existing query. This swallowed `code` into the action value, bypassing callback dispatch and reaching the normal bearer-authenticated admin handler. The corrected URL has no query or fragment; the dispatcher recognizes top-level OAuth `code`/`configurationId` parameters and invokes the same cookie/state/session/installation validations. A query-free admin request with no OAuth parameters still requires normal Firebase authentication. The old malformed shape returns `vercel-callback-url-misconfigured` without logging its value. Do not manually repair or retry an old callback URL/code.

**Manual migration after deployment:** update only the existing integration's Redirect URL to the value above and save. No environment variables or credentials change. Return to the TPX Super Admin integration page in the same browser, start a fresh session, choose Specific Projects → travelprox, and authorize within ten minutes. Check for Installation verified with domain automation disabled. This real-provider cycle remains required for acceptance; an unsolicited callback rejection alone is not proof of successful installation.

This is the implemented GET callback. It deliberately rejects requests without a one-use session created by an authorized operator. A direct unauthenticated visit returning an error is expected, not an installation test. Only the stable Preview hostname is accepted. Keep the integration slug `tpx-domain-manager`.

### Private installation URL correction

TPX starts authorization at `https://vercel.com/roger-reeds-projects/~/integrations/tpx-domain-manager?state=<one-use-session-nonce>`. This is the private dashboard path shown by the existing Vercel Integration Console. The generic documented external `/integrations/:slug/new` path resolves through the public Marketplace and returns 404 for this Private integration. Do not change visibility to Public or Unlisted to work around it. The existing integration is owned by/eligible for **Roger Reed's projects**; its slug and configured callback were inspected and match TPX. No additional teams, permissions, credentials or environment variables are required for this correction.

On the private page click **Connect Account**, choose **Specific Projects → travelprox**, review the existing permission list, and complete Vercel authorization. The private dashboard may label the callback source `marketplace`, while the external flow uses `external`; either is accepted only with the same matching browser state/cookie, one-use operator session and verified installation/team/project/scopes. Missing state still fails closed. Neither a source label nor browser-supplied membership in a team grants access. No OAuth `client_id`, `redirect_uri`, `response_type`, secret or token is added to the browser URL: this is the integration-installation flow, not Sign in with Vercel. The exact registered callback is used server-side during the code exchange.

Do not use a Native Marketplace product, Base URL, Redirect Login URL, resource import, Vercel Marketplace billing, or customer domain webhooks for this phase. Keep **Private** visibility and no additional Allowed Teams. Keep **Integration Configuration: Read**, **Projects: Read/Write**, **Domains: Read/Write**; all other optional scopes stay None. During installation choose **only** the `travelprox` project, not All Projects. The server rejects broader project grants and extra API scopes.

## Server environment configuration

Set these in Vercel only for **Preview**, Git branch **`preview/multi-tenant-foundation`**. Never use a `VITE_` prefix. Do not put credentials in chat, source, browser code or command arguments. The connector/CLI deployment identity is separate from the runtime integration identity.

| Variable | Value / handling |
| --- | --- |
| `TPX_VERCEL_INTEGRATION_AUTH_ENABLED` | `true`, after private integration creation and credential installation; enables auth only |
| `TPX_VERCEL_INTEGRATION_CLIENT_ID` | Integration Console client ID (`oac_…`), server configuration |
| `TPX_VERCEL_INTEGRATION_CLIENT_SECRET` | Integration Console client secret; Sensitive environment variable |
| `TPX_VERCEL_INTEGRATION_TOKEN_KEY` | Independent cryptographically random 32-byte key encoded as 64 hex characters; Sensitive environment variable |
| `TPX_CUSTOM_DOMAIN_PROJECT_ID` | `prj_Aq1TPI8o96wpIBAJkATXtw4LOgPn` |
| `TPX_CUSTOM_DOMAIN_TEAM_ID` | `team_4DmeYQFJsRmDgmNg1LLsxfid` |
| `TPX_CUSTOM_DOMAIN_GIT_BRANCH` | `preview/multi-tenant-foundation` |
| `TPX_CUSTOM_DOMAIN_AUTOMATION` | **`false` or absent. Keep disabled throughout CD2A-Auth.** |

Vercel must expose system environment variables `VERCEL_ENV`, `VERCEL_GIT_COMMIT_REF` and its project identity. Redeploy Preview after installing environment variables. `TPX_CUSTOM_DOMAIN_VERCEL_TOKEN` is obsolete and ignored; do not copy a one-hour token into it. No refresh-token variable or manually supplied installation-ID variable is needed. The callback stores the verified installation ID server-side.

Use a secret manager or a local cryptographic generator to generate the encryption key and enter it directly into Vercel's Sensitive variable editor. Keep a secure recovery copy. Rotating this key causes the service to request a new token rather than use an undecryptable cache. Rotating the client secret requires a Preview redeploy; never expose the old or new value in logs.

## Manual installation steps

1. Review the deployed [integration documentation](https://preview.travelprox.com/integrations/tpx-domain-manager/), [EULA draft](https://preview.travelprox.com/integrations/tpx-domain-manager/eula/) and [privacy draft](https://preview.travelprox.com/integrations/tpx-domain-manager/privacy/). The legal drafts require owner/legal approval before use as operative policies. The featured PNG is at `/integrations/tpx-domain-manager/assets/featured.png`; see [the preparation/review checklist](tpx-domain-manager-review.md). These public pages are separate from the authenticated operator page. No form fields or agreement acceptance were changed by preparing them.
2. After reviewing the final configuration, create the **private** integration with the exact Redirect URL above. This assignment does not change or submit the integration form or accept its agreement.
3. Install the listed Preview environment variables securely. Leave domain automation disabled. Redeploy Preview.
4. Sign in with the verified TPX Super Admin account. Open `https://preview.travelprox.com/super-admin/domain-integration/` in the same browser. The page shows whether server credentials are configured.
5. Click **Authorize installation in Vercel**. This creates a ten-minute operator session, sets a Secure/HttpOnly/SameSite=Lax host cookie and starts Vercel's external installation flow. Use the intended Vercel team and select only `travelprox`. Complete Vercel's authorization within ten minutes.
6. The callback verifies the session, exchanges the one-use code, obtains a fresh client-credentials token, and checks installation ID, integration ID, team, exact project selection, scopes and project ownership. It returns only to an allowlisted HTTPS Vercel integration/team path, or to the fixed TPX operator page when no return URL is supplied. Visit the operator page again to confirm **Installation verified. Domain automation remains disabled.**
7. Failed or expired sessions must be restarted from the operator page. Do not paste callback codes or tokens into chat. If project selection is too broad, correct it in Vercel before restarting. Starting another session is limited to once per 30 seconds per operator.

## Token lifecycle and security

- `POST https://api.vercel.com/v2/oauth/access_token`, form-encoded `grant_type=client_credentials` and `installation_id`, using HTTP Basic client authentication. No requested `scope`; tokens inherit installation grants. The authorization-code exchange token is never used or stored. Vercel issues no refresh token.
- `platformIntegrations/vercelDomains` stores verified installation association only. `vercelInstallSessions/{sha256(nonce)}` stores one-use operator sessions; no raw nonce or authorization code persists. Consumed/expired sessions cannot be reused. Configure a future TTL policy on numeric session expiry only after adding a Firestore timestamp field; TTL is not required for authorization correctness.
- `vercelIntegrationTokens/{installationId}` stores AES-256-GCM encrypted access tokens with client/installation authenticated binding and returned expiry. These collections are covered by existing client-deny Firestore rules. No client can read them through the application. Tokens and upstream response bodies never enter audit records or errors.
- Renew on demand when fewer than two minutes remain, using returned `expires_in`, not a hardcoded token lifetime. In-process single-flight plus a 30-second Firestore lease prevents simultaneous workers from issuing redundant tokens. An abandoned lease can recover; token failures back off for 30 seconds. No cron or periodic domain checks are added.
- Every fresh token is checked against Vercel installation/project reads. Revoked installations, wrong grants and domain API authorization failures invalidate cached authorization and require reauthorization. Invalid client credentials fail closed with a sanitized error and cooldown. Domain mutations are never replayed automatically to recover authentication.
- Installation requires a verified authenticated Super Admin at start and rechecks the server role when consuming the session and committing the connection. Callback state must match the browser cookie and hashed unexpired session. Redirects reject other origins, credentials, unexpected paths, fragments, backslashes and control characters.
- Vercel platform request logs may record callback query parameters outside application control; treat those logs as sensitive, restrict access/retention, and never export secret-bearing traces. The application sets `no-store` and `Referrer-Policy: no-referrer` and does not log codes, tokens or provider response bodies.

## Validation and remaining acceptance

Targeted tests exercise the existing `/api/admin` HTTP handler through installation start and successful callback, cookie/state rejection, Super Admin checks, expiry/replay, grants, encrypted Firestore codec round trips, concurrent renewal, abandoned leases, key rotation, revocation, error cooldown, founder protections and custom domain regressions. Provider responses are realistic controlled fixtures; an actual Vercel installation still requires the operator's private integration and credentials. That manual cycle must be completed before claiming real-provider authentication is verified.

No external hostname, DNS record, routing, TLS check, periodic revalidation or customer interface is enabled by this phase.

References: [Vercel short-lived tokens](https://vercel.com/docs/integrations/create-integration/short-lived-access-tokens), [installation flow and form fields](https://vercel.com/docs/integrations/create-integration/submit-integration), [Vercel integration API permissions](https://vercel.com/docs/integrations/create-integration/vercel-api-integrations).
