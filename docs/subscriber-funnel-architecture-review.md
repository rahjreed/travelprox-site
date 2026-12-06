# Subscriber domain and funnel architecture review

Date: December 6, 2026. Baseline: `4a0db9b2d1967d38f55065eea2e86b0300497631`.

## Finding before architectural changes

The intended one-subscriber-host, many-independent-funnel-paths model is **not implemented**. Current storage has one website draft (`workspaces/{workspaceId}/state/website`) and one website publication (`published/{workspaceId}_site`). A workspace can have multiple quizzes, each with independent questions and results. Its personalized TPX hostname and customer-owned domain resolve to the same single website publication. Public host routes allow the root and existing `/p/`, `/q/` and `/go/` links; arbitrary `/greece`, `/africa` and `/china` paths are rejected.

Current membership funnel capacity is enforced through quiz publishing. It does not independently count multiple website funnels because those do not yet exist. Existing linked quiz, result media, CTA and campaign attribution belong to the current website/quiz model, not independent website-path records.

No major restructuring is included in the controlled hostname test. A successful test validates the current single-site architecture only and must not be represented as approval of the intended multi-funnel launch experience.

## Required follow-up design

Reuse the owning workspace, current domain registry, entitlement checks, provider leases and host restrictions. Add immutable workspace-owned funnel identities, independent draft and published snapshots, a transactionally unique normalized path-to-funnel index, publication states and membership limits for the actual published-funnel count. Bind quizzes, results, CTA and attribution to the resolved immutable funnel identity. Resolve both personalized and customer-owned domains through the same workspace-scoped path map. Reserve private/system route names; fail closed on missing, unpublished, ineligible or foreign paths. Preserve existing TPX publication and marketing links through compatibility resolution.

Decide how existing standalone quizzes consume the eventual website-funnel quota before changing limits. Existing subscriber content must be migrated explicitly without replacement or data loss. This requires a separate implementation and regression assignment.

## Managed TPX addresses

Subscribers must not configure DNS or SSL for TPX-owned subdomains. The interface now shows simple managed-address statuses (Setting up your address, Ready, Disconnected), a refresh control and the ready link. Customer-owned domain DNS instructions remain available because their owners must configure those domains. Exact-host assignment, provider/TLS facts and test diagnostics stay in Super Admin. General domain automation remains disabled.

## Controlled test boundary

Only `tpx-audit.travelprox.com` may be temporarily assigned to the existing Preview branch. The original wildcard, apex, production, billing and unrelated websites are outside scope. The test uses two operator-provisioned disposable subscriber workspaces in the real Firestore database; it does not test creating a disposable Firebase Auth login. Verified Super Admin authentication authorizes a fixed-operation, exact-origin fixture endpoint. No caller-controlled hostname, owner, plan or publication is accepted. A short Preview/project/team/branch-scoped window permits preparation and read-only verification, never provider writes. Cleanup requires application disconnection and independently verified absence of the exact provider attachment, revokes only marked non-lifetime fixture memberships and removes only their known publications. Records, leads and tombstone audit evidence are retained.

The operator must confirm claim availability before exact provider attachment, verify actual provider association and TLS, test public rendering and real Firestore lead attribution/isolation, prove disconnection immediately stops serving, remove the exact attachment and confirm original wildcard behavior. Final measured results are recorded separately after execution.
