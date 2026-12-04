---
name: fitfood-open-pr
description: Start a FitFood Belgium change on a feature branch, commit and push that branch, and open or update its pull request against main. Use for any repository change that will be committed, including docs, migrations, and skills.
---

# Open a FitFood pull request

1. Inspect `git status --short --branch` and the remote. Fetch `origin/main`. For new work, branch from it with a short name such as `codex/fix-food-search`. When continuing an existing pull request, use its feature branch. Preserve unrelated work and use a separate worktree when it would otherwise be mixed into the change.
2. Before committing, confirm the current branch is the intended feature branch. Apply the relevant checks from the [contributor guide](../../../AGENTS.md). Review staged files and commit metadata for scope and sensitive information before uploading to the public repository. Commit only the files for this change.
3. Push only the feature branch. Never commit on `main` or push to it directly. Look for an existing pull request with that head branch before opening one. Set `main` as the base and verify the head and repository. Use a draft if the change is still in progress or a draft was requested.
4. Describe the user-facing result, the verification performed, and any material rollout or migration implications. Use the connected GitHub tool when it supports the operation or `gh pr create` with an explicit repository, base, head, and body file. Leave review and merge to the [review and merge skill](../fitfood-review-merge/SKILL.md).
