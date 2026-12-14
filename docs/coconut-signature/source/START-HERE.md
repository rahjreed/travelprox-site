# Coconut Escape Signature Edition — approved frontend handoff v1

**Design approved by Rahj (A+). This package is for review-branch integration, not production deployment.**

1. Open OPEN-ARCADE-DEMO.html locally to experience the exact approved standalone preview.
2. frontend/index.html is the same preview separated into reusable HTML, signature.css, extracted assets and demo-only.js. Preserve the visual design. Review screenshots in review/.
3. Read integration/CONTRACT.md and tests/ACCEPTANCE.md before implementing.
4. Integrate the existing original Coconut Escape engine, not the independent simplified demonstration in demo-only.js. Remove all demo scores, sample analytics, fake lead handling and mock install behavior from production. Do not deploy the review/demo files as public site code.
5. Keep original R2G2 edition unchanged. All premium assets exclusive to TPX. The actual game graphics upgrade is a separate follow-up package; no dependency on that work for implementing approved landing page.
6. Start from current stable Preview after verifying branch/head. Last owner-supplied course baseline: 9536b43faafafc6cd1e537e73553fd194f9968b1. Use separate review branch. Preserve existing integrations and do not merge or deploy production without explicit approval.

Not included as production implementations: Firebase, real leaderboard, validated scores, lead/Kit sync, installable PWA, authenticated studio/publishing, real analytics. These must be wired to existing systems. The bundled demo is only the approved visual reference. No live code changed by Jarvis.
