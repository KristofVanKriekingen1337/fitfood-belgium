---
name: fitfood-feature
description: Implement or extend a FitFood Belgium product feature across app, database, or translations.
---

# Implement a FitFood feature

1. Find the requirement and phase in [BACKLOG.md](../../../BACKLOG.md). Read the associated product specification sections and map the actor, subject, affected routes and data ownership. Define observable acceptance checks.
2. Trace the existing feature and callers. Reuse shared validation and query patterns. Preserve older records, source snapshots and the existing behavior outside the requested change.
3. Implement a working slice through its normal entry point. Add EN/NL copy and applicable empty, pending and recovery states. When the slice changes access or history, verify the policy and transaction at the API boundary.
4. Run relevant checks and update the backlog with verified behavior and pending requirements. Keep migrations, generated types, translation changes and tests in the same feature history.
