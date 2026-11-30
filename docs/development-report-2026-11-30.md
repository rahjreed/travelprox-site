# Travel Pro X — membership activation and persistent member tools

Base: latest remote frontend commit `59ef3d543cf87cab0af4fb8366f986b8c5e9ff6d`, fast-forwarded into a clean local `preview/multi-tenant-foundation` checkout before changes. The hero video placeholder, congratulations placement, four numbered A.E.R./Connect cards, footer attribution and optional Kit pricing copy were retained without edits to the two frontend files changed in that commit.

## Activation diagnosis and implementation

The founder's existing workspace was inspected through the authenticated Super Admin interface. Its actual stored entitlement was `pending`, source `none`, plan null, revision 0. No complimentary grant had been saved. The prior form required an expiry and the server rejected indefinite grants. Independently, member login always navigated to the account checkpoint, whose client never redirected active users into a real dashboard.

Lifetime access now requires all of: active status, a known individual plan, source `complimentary`, explicit `lifetime: true`, and `validUntil: null`. A missing expiry alone never grants access. Promotion, affiliate, subscription and organization access continue to require finite expiry. Lifetime grants support Launch, Economy, Business Class and First Class and remain revocable. Grant revisions, Super Admin authorization, billing-source protection and atomic audit events remain enforced.

Active verified accounts receive `/dashboard/` as their server-derived destination. The checkpoint redirects there automatically. The dashboard reads real profile and entitlement data; browser plan selection and `previewClass` parameters cannot change server authorization. Super Admin remains a separate role and link, independent of paid/complimentary membership.

Founder grant application and final browser verification are recorded in the delivery message after the deployed interface is exercised; this report does not assume the account mutation succeeded merely because its code exists.

## Persistent feature audit

| Feature | Before | Implemented member behavior |
| --- | --- | --- |
| Identity and workspace | Firebase / Firestore | Preserved; no account recreation |
| Membership and profile labels | Browser-selected demo plan | Authenticated account summary; editable persistent name/company/objective |
| Website builder | Browser local storage | Tenant-scoped Firestore state, optimistic revisions, server plan checks and bounded image payloads |
| Quiz builder | Browser drafts and client-only quotas | Firestore drafts; server-enforced 0/2/5/10 limits; conflict detection; validation of scoring mappings |
| Published website / quiz | Local demonstration | Explicit public snapshots; publishing and unpublishing; membership checked on public reads |
| Quiz result | Client simulation | Server calculation from validated answer indices and published question/result definitions |
| Private leads | Fictional sample contacts | Consented public quiz submissions, private tenant-scoped lists, revisioned follow-up/status/notes |
| Response reporting | Fictional answers | Stored private answer/result snapshots, including anonymous submissions without contact details |
| Marketing analytics | Sample metrics | Persistent recorded view/submission/lead counts and bounded traffic-source breakdowns |
| Smart Marketing Links | Not connected | Owner-scoped saved campaign links to the owner's published website or quizzes; source attribution |
| Daily missions | Browser-only progress | Member progress stored in Firestore |
| Academy / prompt utility progress | Local browser tools | Still local; no claim of complete cross-device lesson or prompt-history synchronization |
| Corporate blog / Super Admin | Firestore editorial/admin services | Preserved, with lifetime complimentary grant controls added |

The authenticated `/dashboard/` is built from the approved `/dashboard-preview/` layouts. The original demo remains independent. Build-time adapters replace demo inline code and plan overrides; member website/quiz adapters keep draft state in memory between authenticated API requests rather than browser local storage. Generated pages are build outputs, not a second manually maintained design system. Adapter replacements fail the build if their expected source no longer matches.

Website data is bounded at 700 KB per configuration. Large existing local images may need compression or hosted HTTPS image URLs. No storage-bucket permission or media-recording implementation was changed. Requested custom domains remain a draft setting; automated DNS/domain provisioning for subscriber websites is not implemented or represented as connected.

## Public data and tenant boundaries

`workspaces/{workspace}/state/{resource}` holds owner state and revisions. Private leads remain under `workspaces/{workspace}/members/{uid}/leads`. Public snapshots are under `published/{workspace}_{asset}` and are served through a preview-only API that resolves current owner membership. No owner UID, private profile or private scoring metadata is returned by the quiz-read endpoint.

Public answer submissions validate the published quiz, calculate results on the server and use an event ID plus payload fingerprint for idempotency. Repeating a matching submission does not duplicate the lead or counters; changing a previously used ID conflicts. Contact details require affirmative contact consent. Marketing consent is an independent, optional checkbox with timestamp and notice version. Anonymous results require no contact data. No contact is automatically subscribed, emailed or sent to an external provider.

Private response reports and analytics require the owning member's current entitlement. Organization administration never grants access to members' personal leads. Smart Links resolve only fixed internal published destinations; they cannot be used as arbitrary external redirects. Static member HTML is not a data authorization boundary: all private API reads and writes independently authenticate and authorize the user.

## Private Jet

Pricing remains 50 Economy seats at $750/month, 100 at $1,000/month, custom above that. Organization owners/admins can store central branding, share quiz templates, inspect an organization roster and assign/reassign funded seats. Recipients copy shared templates into their own quota-limited workspace, so resulting leads stay private. Branding can be applied to a member's saved website and then explicitly republished. Future automatic propagation of branding to all already-published member websites remains separate work.

The organization pays one subscription; teammate charges are not collected. Organization subscription activation and billing remain disabled. A pending organization can prepare branding/templates, but cannot distribute unfunded active seats. Invitations by email, subscription checkout and custom contract operations remain future work; the current seat workflow uses registered teammate UIDs. Existing independent paid/lifetime memberships are protected against silent replacement.

## Kit preparation and operational gates

Eligible Economy, Business Class, First Class and sponsored Economy seats can save per-workspace Kit preferences. API v4 OAuth connection handling is prepared with an authenticated start, a short-lived HttpOnly/Secure/SameSite state cookie, single-use server state, exact stable-host callback, and AES-256-GCM tokens bound to the workspace as authenticated data. No raw API keys are accepted from member forms or returned to browsers.

Connection remains disabled unless the owner explicitly approves and supplies `TPX_KIT_CONNECT_ENABLED=true`, `TPX_KIT_CLIENT_ID`, `TPX_KIT_CLIENT_SECRET`, and a 32-byte hex `TPX_KIT_TOKEN_KEY` in preview-scoped server environment variables. Register `https://preview.travelprox.com/api/kit?callback=1` as the OAuth callback for a compatible secure Kit app. Kit app registration/approval and a real external authorization cycle are not performed in this batch. Multi-user applications must use OAuth; personal API-key automation is not substituted for the supported app flow. See [Kit authentication](https://developers.kit.com/api-reference/authentication) and [server OAuth flow](https://developers.kit.com/api-reference/oauth-refresh-token-flow).

Even a connected account has `syncEnabled: false`: no outbound subscriber worker is activated. A future approved synchronization rollout must implement token refresh, revocation handling, per-quiz consent/eligibility checks, unsubscribe suppression, deduplication/retries and policy review. Local disconnect removes stored credentials; upstream app authorization should also be revoked in Kit when disconnecting an activated integration. CSV export remains available for consented contacts and other compatible providers. Kit subscriptions are separately purchased and not included in Travel Pro X pricing.

## Verification and limits

Automated coverage includes lifetime grants across every tier, explicit-lifetime requirements, revocation, server routing, persistent quiz state, quota enforcement, stale revisions, publication snapshots, result scoring, idempotency, consent, private lead isolation, Smart Link ownership, Kit tenant-bound encryption/disabled configuration and organization administration. The preview diagnostic creates only synthetic identities/documents and removes them in a finally block; it also tests the new lifetime member and public quiz submission path against Firestore.

Recorded analytics are events, not verified unique visitors, revenue or guaranteed campaign attribution. Before production, public-form abuse controls/App Check or equivalent limits, retention/TTL policies for marketing and OAuth events, bulk exports, media storage, OAuth refresh/revocation integration tests and sustained load testing remain necessary. These are reported deployment limits, not claims that the preview implements them.

No live Stripe billing, rule publication, service-account private keys, standalone Mr. Prompterson changes, recording/audio/export changes, No Time to Share changes, or production merge are included.
