---
name: fitfood-review-merge
description: Review a FitFood Belgium pull request against main, verify CI and approval requirements, and merge the reviewed revision through GitHub when authorized. Use for the review and merge phase of any FitFood repository change.
---

# Review and merge a FitFood pull request

1. Verify the pull request belongs to FitFood Belgium, targets `main`, and has the expected head branch. Read the current diff and record its head commit SHA. Review acceptance criteria, regressions, sensitive information, and any affected authorization or migration. Fix blocking findings on the pull request branch and review again after changes.
2. Inspect the pull request checks on the reviewed commit and wait for CI to pass. Address actionable failures. If the branch changes or a conflict is resolved, review the updated diff and rerun the applicable checks. Respect repository review and approval rules. An author's review of the diff is useful, but GitHub requires a different reviewer when formal approval is required.
3. Merge only a ready pull request with passing checks and satisfied review requirements. Use GitHub's merge operation with a supported merge method and guard against the head changing. With GitHub CLI, use `gh pr merge` with `--match-head-commit` set to the reviewed SHA. Never bypass repository rules or merge by pushing directly to `main`. For a review-only request, report findings and leave the pull request open.
4. Verify GitHub reports the pull request as merged and that the merge commit is reachable from `origin/main`. Report the pull request link and what was checked. If merging is blocked, report the specific remaining check, review, or conflict.
