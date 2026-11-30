# Corporate blog and Super Admin preview

Stable preview: `https://preview.travelprox.com`, bound in Vercel to `preview/multi-tenant-foundation`. It serves development-project APIs; production domains and the production branch are unchanged. Use this hostname for future Google sign-in testing. Firebase Authentication must authorize this one exact hostname. Existing rotating preview authorizations can remain during testing; do not add wildcard origins.

## Browser verification completed

The real verified Google user reached the account checkpoint on the prior immutable preview. Refreshing verification and reloading the page both returned “Your private workspace is ready” with membership still pending. No browser console errors were captured. This closes the prior positive browser → Firebase identity → API → keyless Firestore → account-response verification gap. Moving to the stable hostname may require one new sign-in because Firebase browser sessions are origin-scoped.

## Blog

`/blog/` lists published company articles, with pagination and single-article URLs such as `/blog/?post=article-slug`. It uses the existing navy, gold, white and slate visual language. Homepage navigation and the footer link to the blog. The public page has loading, empty, retry and missing-article states.

`blogDrafts/{slug}` is private editorial state; `blogPublished/{slug}` is an explicit public projection. Draft save does not change the public version. Publish copies the saved version into the public collection; unpublish removes only that copy and retains the draft. Revisions reject stale edits and concurrent overwrites. Content is plain text with paragraph and `##` section-heading support, rendered using DOM textContent. There is no arbitrary HTML execution or embed support. Public responses whitelist editorial fields; private draft metadata and admin identity are excluded.

No fabricated news or customer articles are seeded as published content. An empty journal is intentional until an authorized editor publishes its first article. The diagnostic temporarily publishes a clearly labeled synthetic preview article, unpublishes it and removes every test record.

## Super Admin

`/super-admin/` requires a verified Firebase user plus `platformAdmins/{uid}` containing `role: "super-admin"` and `active: true`. Organization owner/admin roles and token/browser-submitted role fields never satisfy this check. The role is re-read inside every protected transaction. Client Firestore access to role, audit, drafts and private leads remains denied by the existing catch-all rules. No public API can create or change a platform-admin role.

The dashboard provides:

- Paginated provisioned-subscriber and organization directories; personal lead data is excluded.
- Blog draft editing, previewing, publishing and unpublishing with revision protection.
- Current individual membership inspection and complimentary/promotion/affiliate grants with required reasons and finite expiry, capped at 366 days.
- Manual grant revocation, stale-grant conflict checks and protection against replacing subscription/organization grants.
- An append-only platform audit log. All mutations write an audit event atomically with their data changes.

Admin directory pages are ordered by document ID, including the audit view; they do not claim to be chronological analytics or a complete subscriber count. Organization summaries expose subscription status, plan, capacity and expiry, not unrestricted billing-provider data. Grant sources model authorized manual access; campaign-code redemption and affiliate payout/accounting systems remain future work.

## Initial role setup

The initial role must be provisioned through a trusted administrative path after explicitly approving the recipient. The planned recipient is the verified Google account identified in Firebase Authentication, not an email allowlist or a first-user-wins rule. The exact UID and proposed record are reviewed with the owner before a Cloud console write. Store the record at `platformAdmins/<verified-uid>` with `active` boolean true, `role` string `super-admin`, and an approval/audit note. Existing roles must not be overwritten blindly. Subsequent role-management tooling is deliberately not exposed in this batch.

Authorizing the new Firebase origin and granting the first platform-admin role are access changes requiring action-time confirmation under the browser tool's confirmation policy. Ordinary implementation, test records, preview deployment and read-only checks proceed as authorized by the development request.

## Validation

The automated suite now includes 41 tests: the original authentication, provisioning and tenant checks plus admin/organization-role separation, role revocation, draft privacy, publish/edit/unpublish behavior, stale revision protection, pagination, protected billing grants and bounded manual grants. The live secret-protected preview diagnostic also exercises synthetic Super Admin denial/acceptance, manual grants/revocation, draft privacy and publish/unpublish cleanup. Use `npm run test:preview -- https://preview.travelprox.com` with the ignored temporary diagnostic credential; a future expiry must be configured on the preview branch before deploying the diagnostic.

Both new APIs remain preview-only. No rule publication, production merge, Mr. Prompterson recording change, or No Time to Share integration is part of this batch.
