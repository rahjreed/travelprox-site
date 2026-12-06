# Preview integration and regression audit

Audit completed December 6, 2026. Scope: Brand Studio's sixteen templates, both quiz builders, public quizzes, lead ownership and the CD3 domain boundaries. Production, DNS, the existing wildcard, billing configuration and domain automation were not changed. No hostname was activated.

## Repository synchronization

The starting stable Preview deployment was READY at `6eaa1e5a5cfdea413a46f68a1a7ad327034a51fc`; local HEAD and remote matched. Git ancestry verified that it includes `df1dc96f7c29dc90eb8b3555409a756ff412aa6d`, the universal quiz/result-media work, all sixteen Brand Studio templates and CD3. Subsequent independently committed Preview work is preserved when reconciling the final audit commit. The final SHA and READY deployment are reported in the delivery message; neither production nor the wildcard is promoted or reassigned.

## Results and evidence boundaries

The application suite initially passed 381 tests, including 29 added audit regressions. After preserving newer independently committed arcade work, the final combined suite passes **391 automated tests, zero failures** (`npm test`). Two separate build-artifact checks pass: public asset/tenant-shell isolation and the twelve-function budget, plus correct authenticated loading of the fixed quiz preview. That is **393 automated tests passed, zero failed**. The production build passes; its existing Prompterson chunk-size warning remains.

Additional external checks passed for **32/32 default image URLs** (HTTP 200, image MIME type and nonempty content). Results are in `audit-results/template-images.json`; rerun with `scripts/audit-template-images.ps1`. Node's HTTP transport failed before getting responses in this environment; those attempts were replaced with the Windows client, including a known-good control. They were not treated as broken photographs.

Browser editing and publishing used `tests/integration-browser.mjs`, a loopback-only server with two disposable **memory-only** workspaces and the real member/public API handlers, entitlement logic and built UI assets. Its substitute identity/client is test-only and never deployed. No founder website, quiz, lead, membership, billing or XP data was modified. These checks validate the integrated application flow; they do not claim a fresh real-Firestore write or new live custom-host activation. Live hostname/DNS/TLS remains the explicit approval checkpoint below.

## Website template matrix

Every row passed: selectable registry/editor agreement; default hero and supporting-photo HTTP delivery; desktop (1440px configured) and mobile (390px configured) rendering; theme selection, Back to Default and no root horizontal overflow; and an automated save → publish → public read → unpublish cycle preserving customized section content/order and enforcing white-label downgrade behavior.

| Template | Type | Photo pair | Desktop / mobile | Save / publish |
|---|---|---|---|---|
| Caribbean Escape | Vacation | Pass | Pass / Pass | Pass |
| Mountain Retreat | Vacation | Pass | Pass / Pass | Pass |
| Theme Park Adventure | Vacation | Pass | Pass / Pass | Pass |
| Ocean Voyage | Vacation | Pass | Pass / Pass | Pass |
| Metropolitan Escape | Vacation | Pass | Pass / Pass | Pass |
| Vegas Nights | Vacation | Pass | Pass / Pass | Pass |
| African Horizons | Vacation | Pass | Pass / Pass | Pass |
| China Discovery | Vacation | Pass | Pass / Pass | Pass |
| Aqua Adventure | Vacation | Pass | Pass / Pass | Pass |
| Mediterranean Escape | Vacation | Pass | Pass / Pass | Pass |
| Dubai Royale | Vacation | Pass | Pass / Pass | Pass |
| Thai Paradise | Vacation | Pass | Pass / Pass | Pass |
| Pacific Mexico | Vacation | Pass | Pass / Pass | Pass |
| Grand Resort Escape | Vacation | Pass | Pass / Pass | Pass |
| Travelpreneur | Business recruiting | Pass | Pass / Pass | Pass |
| Travel Collective | Business recruiting | Pass | Pass / Pass | Pass |

Rendered content widths matched the viewport content widths (1425px desktop and 375px mobile, excluding the scrollbar). Both hero and quiz invitation retained theme photography in all 32 browser matrix rows. Solid-color background selection removed the photograph; Back to Default restored it. Browser section reordering, saved draft feedback, both upper and lower Preview Website buttons and actual isolated website publishing passed. The inline Quiz Builder is immediately below template selection in all templates; add/remove/save-and-connect completed through the member API. Upload format/compression limits and physical-device/cross-browser testing are not newly exhaustively exercised in this audit.

## Universal quiz verification

- Each supported question count 1–10 saved/published/submitted correctly through the server logic. Zero and eleven were rejected. Existing two-answer quizzes without result extras still publish/read correctly.
- The dedicated builder reached ten questions, disabled Add, created four answer fields per new question, removed back to one and disabled removal of the last question. The inline builder likewise added a four-answer question, removed it and saved/reconnected the original quiz.
- Browser answer selection showed the gold selected style; Previous retained that answer. Progress advanced to 50% and 100% in the two-question published flow. Website preview and dedicated preview use the shared universal presentation.
- Both previews and the published form rejected missing required name/email/contact permission before results. Marketing consent remained an independent optional checkbox and was left off in the successful tests.
- Website and dedicated builder previews completed without any lead records in either workspace. Published browser submissions appeared in the owning Lead Studio, with campaign/source, answers, contact permission and `marketingConsent: false`; the other workspace had zero leads. Retry/idempotency and forged-input cases also pass automated regressions.
- Result-specific media/button fields saved and published correctly. The Vimeo URL was normalized into `https://player.vimeo.com/video/76979871`, and its player/thumbnail loaded. Referral button href and `_blank` behavior were verified, with `noopener noreferrer` in the renderer. A sample YouTube clip returned the provider's unavailable screen; subscriber video availability/embedding permissions are external dependencies, not a promise that every valid URL will play. Unsupported video and unsafe destination URLs remain rejected server-side.
- A true 375px iframe rendering context completed the published quiz with no horizontal overflow. Following the contrast correction, result headings computed to `rgb(248, 250, 252)` on the navy card.

## Defects corrected

1. **Dedicated Quiz Builder preview used the legacy player.** It revealed results before contact collection, lacked the shared progress/selected-answer behavior and discarded the previous answer when navigating back. Replaced that isolated preview with `public/member/quiz-player.js`, reusing `universal-quiz.js` and existing styles. The renderer has no fetch, identity, persistence or lead-writing path. Closing clears the preview DOM. A behavioral regression verifies progress, retained selection, required fields, optional marketing consent and result extras without network/storage.
2. **Published result headings were dark on the navy result card.** The light-panel heading variable from shared styles conflicted with the preexisting dark result treatment. A scoped CSS variable correction restores light headings and the gold/navy badge while leaving the approved layout and light question/contact panels intact.
3. **Authenticated Brand Studio retained obsolete demo publishing notices.** The build adapter now replaces the claim that publishing/domain setup is unavailable and removes the disabled coming-soon publish stub only from authenticated output. Actual Website actions and both preview controls remain intact; the demo source is preserved.

The first audit harness run exposed a missing transactional `list` method in its memory store, which was fixed in the test helper. An intermediate build correctly rejected the changed preview-close adapter anchor; the build adapter was updated and the final build passes. Neither intermediate harness failure was a deployed product regression.

## Domain integration and restrictions

Existing standard published URL, custom-host and personalized-subdomain regressions pass: verified project/branch/hostname bindings; current membership and white-label enforcement; publication and owner isolation; quiz/lead/source binding; public asset allowlists including universal quiz assets; rejection of private/auth/admin/billing routes; ownership verification, expiry/revalidation, stale/racing operations and immediate disconnect. The domain operator/member interfaces retain read-only checks while writes are disabled. Existing encrypted token renewal and founder/Super Admin protections pass.

Personalized and custom-host routing in this audit is **synthetic regression coverage**, not a newly attached live hostname. The earlier CD2B live cycle remains documented separately. No domain attachment, DNS record or wildcard change was executed during this audit.

## Controlled live activation plan — NOT EXECUTED

Recommendation: proceed only with an explicitly approved, disposable **exact** Preview hostname and disposable verified subscriber; do not enable general automation or move the wildcard.

1. Reconfirm READY audited SHA, installation scope and disabled automation. Read the exact proposed hostname's DNS/HTTP/provider assignment and obtain explicit authorization if it currently resolves through the production wildcard. Suggested TPX test name: `tpx-audit.travelprox.com`; it is a proposal, not an availability claim or reservation. A custom-host test requires a separately approved unused customer-controlled hostname.
2. Use a dedicated verified test subscriber with a temporary eligible membership, never the founder workspace. Reserve its TPX name/custom domain through CD3. Publish disposable website and quiz data. Record original platform URLs, entitlement source, lead counts and provider state. No Stripe subscription/charge is needed.
3. After approval, attach **only the exact name** to `travelprox`, branch `preview/multi-tenant-foundation`. Existing `*.travelprox.com`, apex, production and all other subdomains remain untouched. Prefer a single scoped operator attachment while application automation remains disabled. If the existing controlled automation path must be used, obtain approval for an exact-host, short expiry window and restore false immediately afterward. Do not broaden the provider adapter to all domains.
4. Have the owner add only exact provider-returned DNS/ownership records if necessary; never guess targets or replace wildcard/nameservers. For an external custom domain, require the workspace TXT proof. Confirm ownership, DNS, exact assignment and TLS before enabling content.
5. Walk HTTPS site → quiz → required contact form → result video/link → owning Lead Studio on desktop and mobile. Compare original TPX URLs. Verify independent marketing consent, source attribution, duplicate handling, white labeling and another workspace's rejection. Check private routes and cache headers. Force read-only revalidation and measure first/repeat latency.
6. Disconnect in CD3 and prove serving stops immediately. Remove only the confirmed exact Preview attachment, revoke/unpublish only disposable fixtures, restore automation false/expiry, and have the owner remove only new test DNS values. Confirm original wildcard behavior and all original records/assignments remain intact. Keep audit/tombstone evidence.

**Approval checkpoint:** no live activation is included in this completed audit. Remaining gates are approval of the exact hostname/temporary override and test subscriber, plus any required owner DNS action. Physical mobile-device testing and subscriber-specific video permissions remain separate validation limits. Ready for a controlled test, not approval for broad public hostname rollout.
