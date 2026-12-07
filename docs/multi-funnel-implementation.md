# Independent multi-funnel implementation

**December 7 continuation:** The controlled live hostname/path gate is now complete and cleaned up. See [live-hostname-path-validation.md](live-hostname-path-validation.md) for the recovered checkpoint, remaining live checks, expiry-resume fix, evidence and Preview-only release. Statements below describing that gate as outstanding record the earlier release's scope.

Starting point: `aa98b28a573d069ff223ddd92ee2d2499fe74eff`, branch `preview/multi-tenant-foundation`. This report supersedes the implementation gaps in the earlier architecture review; the earlier live hostname audit remains a historical record. Preview only; no production rollout or hostname activation is included.

## Approved product decisions

- The published primary website at `/` consumes one slot.
- Simultaneously served publications are limited to Launch 0, Economy 2, Business Class 5 and First Class 10, using existing verified entitlements.
- Drafts consume no publication slots. Each workspace may retain 25 funnel records, with combined draft website/quiz input capped at 740 KB and the existing 700 KB website validator retained. There is no automatic deletion or paid storage service.
- Standalone quizzes keep the existing separate membership allowance. A funnel owns one embedded quiz, with 1–10 questions and existing result/video/CTA validation; it consumes no standalone quiz slot.
- Existing website links, standalone quiz links, marketing links, subscriber data and lead history are preserved.

## Batch 1: storage and transactional publishing

`server/funnels.js` owns the new workflows, dispatched through the existing member API rather than a new Vercel function.

```
workspaces/{workspace}/funnels/{id}                     metadata, owner, path, revision, publication intent
workspaces/{workspace}/funnels/{id}/content/draft        independent website + quiz/results/CTA
workspaces/{workspace}/funnels/{id}/publications/current atomic complete public snapshot
workspaces/{workspace}/funnelPaths/{slug}               current claim or retired tombstone
workspaces/{workspace}/publishing/current               root ID, ordered publications, draft count, revision
workspaces/{workspace}/funnelOperations/{operationId}   idempotent operation receipt
workspaces/{workspace}/funnelStats/{id}                 funnel-specific aggregate analytics
```

Funnel IDs are immutable. Every create, publish, unpublish, selection and swap reads the current entitlement and shared publishing manifest in the same Firestore transaction. Concurrent final-slot publishes and duplicate slugs cannot both succeed. Snapshot, metadata, slot changes and operation receipt commit together. Saves and financial-free publication operations reject stale revisions; receipts reject reuse with different input.

Swap Funnel requires a currently active outgoing funnel and a prepared, unpublished incoming draft. It validates both revisions and the complete incoming website/quiz before atomically replacing the outgoing slot. Failure leaves the outgoing publication untouched. Both drafts, prior snapshots and leads remain stored. The UI requires a named outgoing selection and explicit confirmation.

On downgrade, the ordered publication list is retained. Public reads immediately restrict serving to its first eligible N entries, independently of billing mutation jobs. Excess entries display Paused by membership limit. Subscribers can select which retained entries use their available slots. No content is deleted. Unpublishing an active entry can make the next retained paused entry eligible; the UI discloses this. Launch cannot publish, but retained records remain intact.

## Batch 2: migration safeguards and compatibility

Migration is **opt-in per workspace**, not a background rewrite of all subscribers. Open My Funnels, review the existing website, then choose Enable My Funnels. A read-only review precedes setup.

One transaction reads the legacy website draft, current root publication, standalone quiz array and relevant published quiz. It constructs the new `primary` funnel using draft and published versions separately; unpublished edits never become live. A missing published quiz stays absent, with a review warning, rather than being silently published from a draft.

Original website draft/publication documents are preserved under `migrations/multiFunnelV1/sources/`. The completed checkpoint records source revisions and canonical SHA-256 checksums. Backups and checkpoint are create-only; all migration writes commit together. Concurrent source edits conflict with the transaction. Repeated completed migration is a no-op. Inconsistent ownership or unexpected existing records require review rather than overwriting data.

The root site keeps its original `{workspace}_site` publication ID. Its response is resolved from the canonical root snapshot through the existing public API. New funnel site and quiz IDs are stable independently of slugs. Existing standalone quiz documents and IDs are not rewritten. Their established white-label behavior is retained while embedded quizzes use their own funnel settings. Historical leads/events are not relabeled based on guesses.

After migration, stale clients attempting legacy root website saves/publishes receive `funnel-editor-required`; the current editor reloads canonical data. Standalone quiz editing remains separate. There is one authoritative funnel editing service.

**Rollback safeguard:** do not deploy a pre-funnel reader after migrating workspaces: it cannot interpret the new root pointer. Use a reader-compatible forward fix, or perform an explicit operator recovery that first exports current drafts/publications and verifies source checkpoints. Never blindly restore the old backup over post-migration subscriber edits. No destructive rollback or automatic restoration tool is included.

## Batch 3: shared secure routing and attribution

Both personalized TPX subdomains and eligible customer-owned domains resolve through the same authorized hostname → workspace → path → publication flow. Root `/`, `/greece`, `/africa`, and corresponding `/quiz` or `/greece/quiz` routes are supported on authorized subscriber hosts. Platform `/p/`, `/q/` and `/go/` links remain supported.

Hostname ownership and provider/TLS readiness no longer depend on the root remaining published. The root can return 404 while another eligible path continues serving. Domain interfaces can link to an available funnel when the root is unpublished. Ready address links are shown in My Funnels for connected workspace domains.

Slugs canonicalize allowed case, use letters/numbers/single internal hyphens, and are limited to 60 characters. Reserved authentication, API, dashboard, billing, asset, platform and infrastructure names are rejected. Traversal, encoding tricks, separators, control characters and nested arbitrary paths are rejected. Slug claims are workspace-local and transactionally unique. Renaming retires the old path with a non-serving tombstone; stable TPX links remain unchanged.

Middleware verifies the actual target publication before serving new website/quiz shells. Ambiguous pretty-path requests containing publication-ID overrides are rejected. Every public API operation independently rechecks domain, workspace, immutable owner, membership and publication eligibility. Unknown, foreign, disconnected, expired, unpublished and quota-paused targets fail closed. Custom hosts cannot access private pages or member, admin, auth and billing endpoints. Responses retain private/no-store and hostname-aware cache headers; no shared tenant cache was introduced.

Website/quiz/results/CTA publish as one snapshot. Public quiz reads expose questions, not scoring/results. Submission includes the reviewed publication revision; stale versions cannot silently score against changed questions. Lead and event attribution is server-derived (`funnelId`, `publicationRevision`, `entryPath`) in addition to the existing bounded campaign source. Identical event retries remain idempotent. Contact permission remains required and marketing consent separate. Campaign parameters survive website-to-quiz navigation.

## Batch 4: approved interface reuse

My Funnels is a small library using the existing dashboard panels and typography at `/dashboard/business/funnel-library/`. It offers review/setup, creation, duplication, URL changes, preview, publish/unpublish, selection of paused content, and Swap Funnel. The navigation and unrelated dashboard pages are not redesigned.

Brand Studio retains its 16 templates, background controls, section content/order, inline Quiz Builder and both Website Preview buttons. Explicit funnel context binds its existing storage adapter to one canonical draft. The dedicated existing Quiz Builder likewise edits the selected funnel's quiz/results/CTA through the same save service. A standalone quiz can be copied into a funnel without changing the original; later edits remain independent. Funnel context clarifies that no standalone quiz slot is used.

Preview carries the selected funnel ID into the existing shared preview player and cannot create leads. Publishing controls publish the complete funnel, not separate partial website/quiz versions. Lead Studio and analytics gain owner-checked funnel filters; old data remains in the all/legacy view. Smart Marketing Links can target independently published funnels. Existing Marketing Itinerary checks recognize funnel drafts and verified publications, reusing existing deduplicated XP rules.

## Batch 5: validation and release controls

Automated release checks: **415 Node tests passed, zero failed**, including the 16 new funnel regressions and the bounded deployed-API validation tests; production build passed. Both public-shell allowlist/shared quiz-preview build checks passed separately: 417 distinct automated checks in total, zero final failures. Regression coverage includes all 16 templates, 1–10 questions, legacy quiz compatibility, authentication, billing, rewards and existing domain lifecycle behavior.

New coverage includes root quota accounting, all three paid-tier limits, concurrent final-slot publication and slug claims, 25-record storage bounds, idempotency, failed/stale swaps, atomic preservation, migration version separation, historical lead/link preservation, standalone white labeling, source checksums, downgrade selection/Launch denial, reporting ownership, host parity, root-independent serving, reserved routes, unknown paths and publication overrides.

Built-interface browser checks passed in a loopback-only isolated memory workspace: legacy review/setup, independent duplication, Brand Studio template/content save, selected preview and preview quiz with no lead, dedicated quiz and CTA edits, publication, explicit swap consent, two active/three retained funnels, and a published Africa lead with `/africa` attribution and no marketing opt-in. The other workspace retained zero leads. A true 375px iframe verified the library and published quiz without horizontal overflow; the swap dialog measured 322px within that frame. Both Brand Studio preview buttons were present and the second triggered the selected-funnel preview. These are browser rendering checks, not physical-device certification.

External result-video playback remains provider-dependent: the sample YouTube clip displayed an unavailable message; its validated embed and referral button remained correctly configured. No promise is made that every externally hosted clip permits playback.

## Preview-only real Firestore validation

The existing Super Admin integration page contains a bounded disposable validation control. It uses the existing admin function and requires verified Super Admin authentication, exact Preview origin/host and a short-lived project/team/branch-scoped window. It never accepts a subscriber UID, workspace, plan, domain or hostname from the browser. It provisions only its deterministic marked fixture with a temporary, non-lifetime Economy grant; paid/lifetime collisions are rejected. Founder role/membership/billing hashes are compared before and after.

Optional operator environment variable: `TPX_FUNNEL_VALIDATION_UNTIL`, an ISO UTC expiry no more than two hours ahead, scoped only to `preview/multi-tenant-foundation`. This permits test preparation, **not domain automation**. Its default is disabled. The control exercises the deployed member/public API dispatchers against real Firestore through trusted fixture identities, then unpublishes and revokes the fixture. It does not create a Firebase Auth login or test a new subscriber sign-in. No additional secrets, Stripe permissions, DNS, provider permissions, paid infrastructure or Vercel functions are needed. Cleanup/evidence remain available after expiry; completed fixtures cannot be reactivated through Prepare.

The real-Firestore results and release details follow below. Existing subscriber workspaces were not mass-migrated by this operator test.

## Restrictions and remaining release gates

General domain automation remains disabled. No hostname is attached and no DNS/wildcard record is changed in this assignment. Production, billing, Private Jet development, Coconut Escape and Mr. Prompterson source/engines remain unchanged. The build adapter changes only website/funnel integrations; its existing arcade/recording generation blocks are unchanged.

This completes the independent architecture on Preview, not a production migration or broad domain rollout. Production routing/activation still needs its separately approved rollout. Workspaces must opt into migration; unexpected/corrupt legacy records must be reviewed rather than forced. Slug tombstones intentionally do not redirect or become reusable automatically. Public routing still incurs authorization/provider checks and should be measured under production-like load before broad release. No new CDN cache is used to hide those checks.


## Final release and real Firestore results — December 7, 2026

Implementation commit: `92a93e719c6ca9760c498e1c67b4c0ad99644c26`. Validation correction: `4709f7ad38659fd0d9b4333d40b9aa982136a93c`. The latter was READY in deployment `dpl_BidPS1j5csXTGfQAUyfbkS4DmEND`, serving https://preview.travelprox.com. A final report-only deployment loads the expired validation window; the application implementation is unchanged.

Four upstream Coconut Escape commits through `13256ff` arrived after the starting audit. The funnel work was rebased onto them without editing their game changes. No funnel commit changes Coconut Escape or Mr. Prompterson source/engines, Stripe/billing code, production, DNS or the wildcard. Original project-domain assignments were independently reread: all five retained their original names, project, branches, redirects, verification flags and timestamps; wildcard `updatedAt` remains `1789939759011`.

The deployed Super Admin-controlled fixture exercised the existing member/public API dispatchers against real `travel-pro-x-dev` Firestore. Confirmed results:

| Real database check | Result |
| --- | --- |
| Migration and repeated migration | Passed |
| Root counts as one Economy slot | Passed |
| Third publication rejected at two active slots | Passed |
| Atomic Greece → Africa swap | Committed correctly; outgoing content retained |
| Persisted operation retry | Passed after correcting the validation comparison |
| Published quiz scoring and lead persistence | Passed |
| Identical submission retry | Passed without another lead |
| Immutable lead attribution | Africa funnel `bb3725fe-9b90-4974-8052-d352341e3512`, `/africa`, source `Independent funnel audit` |
| Contact / optional marketing permission | `true` / `false` |
| Original standalone quiz | Preserved |
| Founder role, entitlement and test billing records | Hashes unchanged |
| Cleanup | Completed; publications inactive and fixture grant revoked |
| Domain automation | Disabled throughout |

Cleanup persisted `cleanedAt: 2026-12-07T13:54:26.730Z` and `fixtureMembershipRevoked: true`. Drafts, snapshots, operation receipts, the synthetic lead and migration evidence remain available for audit; no subscriber content was deleted. The final `swapCommitted: false` diagnostic reflects both fixture publications being inactive after cleanup, while historical `swapVerified: true` and `leadVerified: true` confirm the completed checks.

The first deployed test correctly completed the swap but incorrectly failed its retry assertion. The harness compared `JSON.stringify(first)` with `JSON.stringify(retry)`. The original result's fields were `id, published, swappedOut, url`; Firestore returned `id, published, url, swappedOut`. A new store regression that reorders persisted map fields reproduced the exact failure. The correction canonicalizes object fields for the test comparison, leaves arrays ordered, and does not change the actual publishing validation or quota enforcement. The submission retry assertion received the same correction. A bounded Resume operation replays the existing receipt rather than executing another swap. Cleanup now safely handles an expired temporary fixture membership without reactivating it. Both normal-order and reordered-map fixture regressions pass.

The final full suite passed **415 tests**, including this reproduction/fix. Two built-artifact checks also passed, for **417 automated checks, zero final failures**. Production builds passed before and after the validation correction. Existing large Mr. Prompterson bundle warnings are unchanged; no recording code was altered.

The deployed subscriber library rendered correctly in a separate read-only founder session, showing First Class lifetime complimentary access and one primary publication occupying one of ten slots. The operator test did not select or mutate that subscriber's content. Subscriber opt-in migration remains available through My Funnels; no forced bulk migration is enabled.

The validation environment window was then explicitly expired. Final operator controls must show Run and Resume disabled, while read-only evidence and bounded cleanup remain available. `TPX_CUSTOM_DOMAIN_AUTOMATION` was never enabled, and no hostname attachment or DNS action occurred. The temporary local test server and created local test tabs were closed.

### Validation limits and remaining launch gates

- Host/path parity, unknown/reserved paths, root independence, private-route rejection, tier limits and tenant isolation passed request-level regressions with synthetic trusted-provider facts. This assignment did not attach a live hostname for another `/greece` → quiz → lead test. That final live activation test remains separately controlled.
- Real Firestore testing used a marked operator-provisioned subscriber identity behind verified Super Admin authorization. A disposable Firebase Auth signup/sign-in and a normal subscriber's real authenticated edit session were not repeated. The approved editor/browser flows were exercised against isolated loopback API fixtures instead.
- Responsive checks used actual 375px rendering iframes because the browser viewport override did not reliably resize the task tab. Library, quiz and swap confirmation fit their frame; physical iOS/Android and additional-browser certification remain outstanding.
- Do not roll back to a pre-funnel reader after opting in workspaces without an explicit data-preserving recovery. Preserve the new schema-compatible reader or export/reconcile post-migration edits before any restoration.
- Broad production migration, production-safe domain activation, paid infrastructure, hostname automation, redirects for retired slugs and new billing workflows are outside this release. No additional secret credentials or manual Stripe configuration is required.
