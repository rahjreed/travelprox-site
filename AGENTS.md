# Permanent development rules

These rules were explicitly requested by the repository owner.

- Commit and push each completed, tested checkpoint to the designated remote development branch. For the current development assignment, that branch is `origin/preview/multi-tenant-foundation`, unless the owner designates another branch.
- Check for newer remote changes before pushing. Fetch and compare the local and remote histories; preserve newer work. Report any previously completed but unpushed work before integrating older changes.
- Never overwrite newer work or force-push.
- Verify that the pushed commit exists on the designated remote branch before reporting an assignment complete. A local commit or deployment alone is insufficient.
- If pushing is unavailable, create and identify a recoverable patch or Git bundle containing the work. Report the push blocker and recovery artifact instead of claiming a successful push.
- At completion, report the repository, branch, full commit SHA, push status and deployment status. Distinguish a verified deployment from one that is pending, failed or not requested.
- Never merge into production or deploy to production without the owner's explicit approval.

Keep paused or unfinished work isolated. Do not treat a saved WIP commit as a completed checkpoint or integrate it without the assignment's authorization.
