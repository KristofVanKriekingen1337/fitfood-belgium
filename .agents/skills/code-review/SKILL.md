---
name: code-review
description: 'Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (does the code follow this repo''s documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). Reports the two reviews side by side, with parallel reviewers when available. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to "review since X".'
---

Review the changes since the selected Git reference along two axes.

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating issue / spec?

Run separate review passes for Standards and Spec. Use two fresh sub-agents in parallel when delegation is allowed and available. Otherwise, do the passes sequentially. Use the existing GitHub pull request or issue details for FitFood when available.

## Process

### 1. Pin the fixed point

Use the reference the user supplies. For a pull request, use its current base and head. For a FitFood feature branch, default to the merge base with `origin/main` when the expected scope is clear. Ask for the base if the review range remains ambiguous.

For a pull request, read the current GitHub diff and record its head SHA. For local work, use the merge-base diff through `HEAD` or the working tree according to the requested scope. Include relevant untracked files from `git ls-files --others --exclude-standard` when reviewing local work in progress. Confirm the references resolve and report an empty diff before starting the passes.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. The user’s request and any specification they supplied.
2. The pull request description and linked GitHub issues.
3. The relevant sections of the [FitFood product specification](../../../docs/product-spec.md) and [backlog](../../../BACKLOG.md), or a feature-specific spec.

Ask for the spec if the intent remains unclear. If no spec is available, report that limitation in the Spec section and continue the Standards review.

### 3. Identify the standards sources

Start with [AGENTS.md](../../../AGENTS.md) and any instructions scoped to the changed files. Include applicable standards from `CODING_STANDARDS.md`, `CONTRIBUTING.md`, or security and architecture documents.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each smell reads _what it is_ → _how to fix_; match it against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

### 4. Run both review passes

When delegating, provide each reviewer with the exact diff, the pinned revision, and the inputs for their pass. Apply the same briefs when reviewing sequentially.

**Standards sub-agent prompt** should include:

- The diff, the reviewed commit range, and any relevant untracked files.
- The list of standards-source files you found in step 3, **plus the smell baseline from step 3** pasted in full (the sub-agent has no other access to it).
- The brief: "Report, per file/hunk where relevant, (a) every place the diff violates a documented standard: cite the standard (file + the rule); and (b) any baseline smell you spot: name it and quote the hunk. Distinguish hard violations from judgement calls: documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Skip anything tooling enforces. Under 400 words."

**Spec sub-agent prompt** should include:

- The diff, the reviewed commit range, and any relevant untracked files.
- The path or fetched contents of the spec.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Under 400 words."

If the spec is missing, mark that review pass as unavailable.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

End with the number of findings and the highest-priority finding in each axis. A review-only request ends with the findings. When the task includes merging, follow the [FitFood review and merge skill](../fitfood-review-merge/SKILL.md).

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.
