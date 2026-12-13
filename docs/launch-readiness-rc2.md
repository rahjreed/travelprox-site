# TPX RC2 — physical-device acceptance readiness

**December 12, 2026: automated/browser preparation passed; physical iPhone Safari and Android Chrome acceptance PENDING.** No physical-device result is marked passed. The owner directed independent automated/browser verification and a simplified essential checklist, with critical blockers separate from post-launch improvements.

## Baseline and evidence reused

Repository `rahjreed/travelprox-site`, branch `preview/multi-tenant-foundation`, application baseline `a63fe0eb9d52ba0ad31b1646dee1ac45b3f506ab`. [Committed RC1 desktop acceptance](https://github.com/rahjreed/travelprox-site/blob/a63fe0eb9d52ba0ad31b1646dee1ac45b3f506ab/docs/launch-readiness-rc1.md) and [its paid 3DS evidence](https://github.com/rahjreed/travelprox-site/blob/a63fe0eb9d52ba0ad31b1646dee1ac45b3f506ab/docs/evidence/rc1-3ds-checkout-2026-12-12.json) remain the accepted desktop baseline. LR3B membership policies, provider-backed timing, publication preservation and the listed active-workspace isolation matrix remain complete. Their provider mutations and closed CD4/diagnostic fixtures were not repeated or reopened.

Pre-existing local changes reverted the RC1 report and deleted its final Checkout evidence file in the worktree. Those changes were present before RC2, were not authored/restored/staged by this task, and are excluded from its commit. Immutable committed links above identify the verified baseline despite that local documentation state. No completed-but-unpushed commit was found: fetched local/remote histories matched before preparation.

## Independent checks completed

The owner explicitly requested automated/browser checks that could be performed independently. One consolidated current-candidate validation was run; no repeated provider acceptance or physical-device substitute was claimed.

| Check | Actual result | Limit |
| --- | --- | --- |
| `npm test` | **473 passed, 0 failed, 0 skipped** | Isolated handler/controller/policy regressions; not phone hardware or real mobile-browser acceptance. |
| `npm run build` | **Passed**; authenticated member pages generated | Existing Prompterson chunk-size warning remains. No production deployment. |
| `node --test tests/integration-build.mjs tests/domain-routing-build.mjs` | **3 passed, 0 failed** | Built artifacts, not live domain/physical-device tests. |
| Desktop in-app browser, 390×844 override | Dashboard and Account document scrollWidth/clientWidth both **375 px**; fixed five-tab navigation stayed inside the viewport after scrolling to the bottom | Scrollbar accounts for the difference from the configured width. Not iPhone Safari, a touch keyboard or device safe-area acceptance. |
| Narrow payment-manager dialog | At 390×844, dialog left/right **19 / 356.2 px** inside 375 px client width; initial focus Close; Escape closed it and restored focus to Manage payment method; Save disabled without consent | Opened existing masked summary only; no Add/replace, SetupIntent, save, charge or plan mutation. |
| Account at 412×915 | document scrollWidth/clientWidth both **397 px** | Desktop rendering only. |
| Short landscape override 844×390 | Account scrollWidth/clientWidth both **829 px**; dialog inside viewport, top/bottom **15.6 / 374.8 px**, with internal vertical scrolling (clientHeight 358 / scrollHeight 525) | Observed bounds/scroll container; does not establish phone rotation or virtual-keyboard behavior. |
| Library and Lead Studio at 412×915 | Each scrollWidth/clientWidth **397 px**; original primary/disposable draft remained visible; existing synthetic lead and exact original private note retained | Read-only navigation/expansion; no edit/save/export/publish or data cleanup. |

[Sanitized RC2 automated/browser evidence](evidence/rc2-automated-2026-12-12.json). The temporary viewport was reset after checks, and the existing dashboard was restored. The approved subscriber remained `rahjreedfx@gmail.com`, Economy active, original 4242 default; the original Business subscriber was outside mutation scope. No account, subscription, publication, lead or recording was created, edited or deleted in RC2 preparation.

`npm run test:preview` was intentionally not used: the existing script can create diagnostic/Firebase fixtures and does not close phone acceptance. Standalone recorder capture, physical camera/microphone, mobile file saving, actual phone accessibility and virtual keyboards were not exercised. No test devices or OS/browser versions have been reported yet.

## Essential manual checklist — run once on each real phone

Use **https://preview.travelprox.com** in normal **Safari on a real iPhone** and **Chrome on a real Android phone**, not the desktop browser or a social-app embedded browser. Record phone model, OS version, browser version and local test date. Use only the approved disposable subscriber, never founder/Super Admin or a real customer. Do one device at a time for any write flow.

Start with existing `rahjreedfx@gmail.com` for the read-only checks. Keep its saved draft/lead, original 4242 default and billing history intact. Do not reset passwords, cancel membership, create another trial, clear browser/site storage, delete recordings or change DNS merely to get a test screen. Do not share passwords, reset links, card screenshots or private video. If blocked, record the exact step/error and stop that flow.

| Essential check and what to do manually | iPhone Safari | Android Chrome |
| --- | --- | --- |
| **1. Sign-in and keyboard.** Sign in to the approved test account with the phone keyboard. Check email/password fields, show/hide password, submit, and correct email/Economy active state afterward. Visit register/sign-in/recovery links without submitting duplicate registration or another reset. New registration/email-link verification on a phone remains a separate pending subcheck and needs a designated approved unused identity. | Pending | Pending |
| **2. Navigation and essential accessibility.** Scroll Dashboard, open Home/Create/Missions/Business/Account, rotate once and increase text/zoom. Ensure essential actions remain reachable. Open/close an Account modal, confirm it does not trap or obscure the page. With VoiceOver/TalkBack, check field/button names, reading/focus order and whether the essential task can be completed. | Pending | Pending |
| **3. Billing surface and real return.** First confirm Account says paid-active Economy and displays the original 4242 method; do not save/change it. A genuine mobile sandbox Checkout/3DS/return needs a separately prepared approved enrollment/lifecycle, Test Mode and agreed test amount. Desktop RC1 does not pass this phone row. Stop before creating another cycle; coordinate that fixture before submitting any test payment. | Pending | Pending |
| **4. New disposable publication and lead.** After a phone-specific fixture is agreed, create a NEW clearly named RC2 draft, use synthetic content/default quiz, save/publish and open the returned link on that phone. Submit one clearly named synthetic lead with contact permission and optional marketing consent off; confirm it in the owning Lead Studio. Do not edit/publish the retained LR3B isolation draft or original subscriber publications. Record the new IDs/URLs; retain them for verification. | Pending | Pending |
| **5. Recorder permissions and export.** Open Mr. Prompterson. Check denial feedback once, then grant only the requested camera/microphone permissions and record a short nonsensitive test take. Stop, play it back, save/download using the app control, and open the exported file outside the browser to confirm picture/sound/duration. Return to Dashboard. Keep existing recordings; do not clear storage. A short take is sufficient for media/export testing; itinerary XP is a separate behavior. | Pending | Pending |
| **6. Refresh/back and recovery.** After a safe completed step, refresh/back and return to Account/library/lead. Confirm the correct account, saved work and membership persist, with no repeated payment or duplicate publication/lead. For an interruption during payment or saving, stop and report rather than resubmitting blindly. | Pending | Pending |

Report each row as **Pass / Fail / Blocked / Not run**, plus the device/version, exact failing step/message and any new disposable IDs/URLs. Manual observations will be labeled owner-observed physical-device evidence; provider/server readbacks will be recorded separately. A partial row does not pass all its subchecks. No physical row changes from Pending until actual device results arrive.

## Critical launch blockers vs noncritical improvements

**Critical gates still pending:** essential phone auth/onboarding, actual mobile sandbox payment/3DS/return, reachable navigation/essential assistive-technology use, publication/lead retention and recorder capture/export on both platforms. Pending is an evidence gap, not an observed defect; this work has not established a physical-device pass or authorized launch.

**Treat a finding as launch-blocking** if it prevents an essential supported flow, hides required consent/payment terms, activates the wrong account/plan, duplicates a payment, exposes another workspace, loses saved work/video, prevents usable media export, or makes an essential task impossible through its required accessibility controls. Pause billing/data-mutating tests on ambiguous outcomes. Security/data/billing failures are not post-launch polish. Recorder/custom-feature release scope can only be changed by the release owner, not inferred from a failed test.

**Noncritical improvements may follow launch** when essential flows remain safe and usable: header density, minor wrapping/spacing, animation polish, optional install/share conveniences, and bundle-size optimization if observed performance remains acceptable. The existing build chunk warning alone is not evidence of a device failure. Severe loading delays, unreadable required text or obstructed controls escalate to a blocker.

Existing LR3B supplemental reset-link/resend/extra-hash cases stay supplemental. Physical sign-in/keyboard/accessibility and mobile Checkout return remain required device evidence; they are not closed by desktop success. Workload/monitoring, recovery rehearsal, customer-owned-domain scope and production-specific release approval remain separate LR2/CD4 gates. No production changes, live billing or paid infrastructure are part of RC2.

## Checkpoint handling

This readiness checkpoint records completed automated and read-only browser results plus a pending manual checklist. Only RC2 documentation/evidence is committed; unrelated local RC1 edits/deletion stay isolated. Review evidence consistency and documentation links, run `git diff --check`, fetch/compare before a normal push, verify its full remote SHA and exact Git-based READY Preview deployment. No further regression repetition is needed unless a device finding or code change justifies it.
