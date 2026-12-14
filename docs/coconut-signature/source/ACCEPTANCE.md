# Acceptance gates
- Visual compare approved desktop/mobile/full-page screenshots; no redesign. Test 320, 390, tablet and desktop, focus visibility, keyboard dialogs, reduced motion, touch controls, no overflow.
- Existing engine regression incl. movement, input buffering, tunnel, power/fruit timing, boss behavior, score, lives, pause/resume, controllers. Test old game route unchanged; R2G2 untouched.
- Public play no auth; studio auth/entitlement server enforced; tenant A cannot read or change B campaign or leads; safe URL/image validation, output escaping, disabled/unpublished campaign denial.
- Complete real play→result→replay→share→offer→lead flow; correct origin after refresh, share and installation; duplicate submissions and forged/replayed score rejected or clearly unverified. No demo content in public output.
- Physical iPhone Safari and Android Chrome: install from multiple subscriber campaigns, app name/icon, distinct launch identities, offline gameplay, online recovery, update offer, uninstall/reinstall.
- Leaderboard scope/time windows, no personal info, nickname moderation, metrics real and deduped.
- Existing TPX regression suite, build, deployed preview checks. Kit disabled remains disabled; no production/merge without approval.
