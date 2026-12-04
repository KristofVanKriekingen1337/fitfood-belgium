---
name: fitfood-database
description: Change FitFood Belgium PostgreSQL schema, migrations, constraints, indexes, policies or database API functions.
---

# Change the database

1. Inspect ordered migrations, generated types and policy tests. Compare the live design in the repository with [docs/database.md](../../../docs/database.md).
2. Create a forward migration. Define ownership, foreign-key deletion rules, validation, indexes and explicit grants. Handle existing rows and preserve historical values. Keep a multi-row operation atomic and account for retries and concurrent edits.
3. Verify RLS for affected parent and child tables and each affected verb. Check both row versions on updates. Restrict definer functions and validate access before reading or mutating protected rows.
4. Rebuild a local test database, apply the forward migration to representative existing data when needed, run database/API tests and regenerate TypeScript types from the resulting schema. Record compatibility or rollout constraints for production review.
