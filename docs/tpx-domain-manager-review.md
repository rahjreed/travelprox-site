# TPX Domain Manager — documentation and draft policy review

Prepared December 4, 2026 against implementation commit `16653a1`. Documentation-only preparation; no backend, authentication, billing, domain logic, integration form, permission or environment changes.

Public routes (Preview):
- Documentation: `/integrations/tpx-domain-manager/`
- EULA draft: `/integrations/tpx-domain-manager/eula/`
- Privacy draft: `/integrations/tpx-domain-manager/privacy/`
- Featured image: `/integrations/tpx-domain-manager/assets/featured.png`

## Owner / legal decisions before using the legal URLs as operative documents

- Confirm Callista Digital's full legal entity, mailing address and contact responsibility.
- Adopt an authorized-user license, assent mechanism, governing law and enforceable warranty/liability allocation; no jurisdiction or monetary cap was invented.
- Confirm Vercel agreement applicability (including EULA/privacy and support obligations) for this private connectable integration.
- Approve data inventory, lawful basis/rights notices where applicable, provider contracts/subprocessors, regions and transfer safeguards.
- Define deletion/retention periods for sessions, installation/token records, domain records, audit records, callback request logs and backups. Expiry is not deletion; no TTL purge was added.
- Confirm log access restrictions and incident/privacy request handling. Revocation does not automatically remove domains or data.
- Verify the actual installation and keep domain automation disabled. No real-provider connection is asserted by this preparation.
- Confirm existing TPX / Callista Digital brand rights for submission. No separate Callista logo file exists in the repository: the featured image reuses the site's Callista Digital wordmark attribution, TPX wordmark/airplane motif and operator-panel labels; no new company logo is invented.

## Image specification and provenance

Current official Vercel pages, checked December 4, 2026, specify a non-transparent 16:9 PNG at 1920×1080, a component-level product visual, concise description and safe margins. Earlier search snippets mention an obsolete 3:2 format; use the current page, not those snippets.

- https://vercel.com/docs/integrations/create-integration/submit-integration#feature-media
- https://vercel.com/docs/integrations/create-integration/integration-image-guidelines
- https://vercel.com/legal/integrations-marketplace-agreement

Source branding/layout: `public/corporate.css`, `public/super-admin/domain-integration/index.html`, dashboard header airplane path and existing Callista Digital footer attribution. Featured panel is labeled a component preview and makes no connected-state claim. Generator: `scripts/create-domain-manager-featured.ps1`.
