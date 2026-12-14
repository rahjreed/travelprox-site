# Travel Pro X — Styled course handoff v2

**Open `OPEN-COURSE-DEMO.html` in a desktop browser to explore the design.** It is a self-contained offline HTML file (no CDN, remote assets or server dependency). It contains sample local grading and progress for visual review; it is NOT the secure subscriber course. Never publish the offline demo or demo answer keys. Direct file/HTTP navigation was restricted by the authoring environment, so browser QA used the exact embedded HTML via Chromium content injection. Local persistence code is included but persistence across reloads under a normal origin remains to be tested in integration.

## For Cody

1. Read this file, original `README.md`, and `integration/ADAPTER-CONTRACT.md`.
2. Review the offline experience and actual browser screenshots under `review/`.
3. Use the four prepared integration UI modules; retain the layout, colors, visual hierarchy, lesson/exercise structure, assessment and certificate. Bind to secure existing TPX APIs. Do not invent a new look. `frontend/` is a standalone developer demo and includes mock data/answer keys: never copy the entire folder into production.
4. Use `chapters/`, `assessments/` and original final exam/certificate documents as canonical material for editorial and server-side assessment work. Do not ship instructor material to public assets. `tools/` contains rebuild and local test scripts. Dependencies for those authoring scripts only: Python + mistune + beautifulsoup4 + playwright + local Chromium. No new runtime dependencies.
5. Implement on separate course review branch and perform full regression, security, build and responsive tests. Preserve existing short course, all XP/progress and actual commercial entitlements. Await owner approval before merge.

**Included:** 12 chapters, 81 lessons, 145 questions (120 + 25), 36 working educational widgets, conceptual diagrams, accessible native forms, light/dark mode, responsive navy/gold academy, final-exam gating, feedback and print-friendly sample completion certificate. Design is implemented, not only described. Existing manuscript and assessment files are unchanged; editorial cleanup remains necessary, especially flattened export examples and reconstructed/condensed chapters documented in README.

**Validated:** source counts, syntax, local Chromium walkthrough of all lessons/widgets, section/final thresholds, complete answer requirement, retake, final gate, sample certificate stability across navigation, light/dark, 320/390px overflow, one-page US Letter landscape certificate print. No hosted tests, real accounts, live integrations, real XP/certificate issuance, source repository edits or deployment. See review/verification.json. A fully integrated course still requires the secure backend and acceptance tests specified in the adapter contract.
