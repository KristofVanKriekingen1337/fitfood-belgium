# FitFood Belgium contributor guide

FitFood Belgium is a free bilingual web app for personal fitness and nutrition tracking, with optional coaching. Keep the product specification, planned architecture and current implementation status aligned. See [product specification](docs/product-spec.md), [architecture](ARCHITECTURE.md) and [backlog](BACKLOG.md).

## Architecture and stack

Use React, strict TypeScript, Vite, Tailwind, shadcn/ui, Lucide, React Router, TanStack Query, React Hook Form, Zod, i18next, Recharts and dnd-kit. Use Supabase Auth and PostgreSQL for identity and data, RLS for authorization, SQL functions for transactional workflows and Edge Functions for operations that require privileged services. GitHub Actions validates changes and GitHub Pages serves the static build.

- `src/app/` owns application setup, routing and shared providers.
- `src/features/<domain>/` owns that domain's components, schemas, API calls and business rules. Keep queries and mutations outside presentation components.
- `src/shared/` holds reusable UI, generated database types, locale resources, units and date utilities.
- `supabase/migrations/`, `supabase/tests/` and `supabase/functions/` hold SQL migrations, policy and transaction tests, and privileged backend code.
- `e2e/` contains Playwright journeys. Colocate Vitest and Testing Library tests with the behaviors they exercise.

Use these locations when extending the app. Create a directory when it gains its first real file.

## Design and code conventions

Use the [design tokens](ARCHITECTURE.md#interface) through shared UI and Tailwind mappings. Use lime for primary actions and progress and purple for coaching, achievements and records. Use English and Dutch translation keys for interface strings. Support keyboard navigation, visible focus, screen readers and reduced motion. Provide meaningful loading, empty and recoverable error states where relevant.

Use named domain types, Zod validation at the input boundary and database constraints at persistence boundaries. Reuse shared business logic and presentation patterns. Keep calculations testable without React and format dates, decimals and units at the display boundary.

## Database and security

Use forward SQL migrations with keys, constraints, indexes, explicit grants and RLS on exposed tables. Regenerate TypeScript database types after schema changes. Keep PostgreSQL timestamps in UTC and preserve business dates where users assign activity to a local day. Store metric values canonically. Preserve logged nutrition bases and separate prescribed workout snapshots from actual results.

Read [security](SECURITY.md) before changing any access path. Enforce current status, role, ownership and relationship in the database on every protected operation. Treat browser inputs and user-editable metadata as untrusted. Keep privileged keys and production data outside source control and all local and CI tests.

## Implementing or changing features

1. Check the backlog and relevant specification sections. Define acceptance criteria and identify affected data, access paths and users.
2. Keep the change scoped. Preserve existing behavior and historical rows. For existing functionality, cover affected callers and previously stored data, including retry and concurrency behavior where applicable.
3. Add appropriate automated tests for each feature or fix. Use Vitest, Testing Library, pgTAP or direct API integration tests, and Playwright with axe as applicable. Authorization changes require allow and deny assertions at the database or API boundary.
4. Run relevant checks and inspect the Git diff before committing. Use focused commits with descriptive messages and track schema migrations, tests, translations and lockfile changes together with the feature.
5. Update the backlog and any design or security documentation affected by the change. Keep changes and validation on local or test systems unless production deployment or migration is explicitly authorized.

## Git and pull requests

Start each repository change on a feature branch based on `origin/main`, or continue the branch for the existing pull request. Never commit on `main` or push changes directly to it, including small fixes and documentation. Open a pull request targeting `main`, review the diff and verify CI on the current revision, then merge through GitHub when the change is ready and permitted by the repository rules.

Use the [branch and pull request skill](.agents/skills/fitfood-open-pr/SKILL.md) and the [review and merge skill](.agents/skills/fitfood-review-merge/SKILL.md).

## Definition of done

Acceptance criteria and automated checks pass. Type checking, lint, formatting and the build pass as applicable. English and Dutch strings, desktop and mobile layouts, keyboard and accessibility behavior, and relevant loading, empty and error states are verified. Authorization and historical integrity are tested at the backend for affected resources. The Git diff contains no secrets or unrelated edits. Documentation and backlog status match the verified result.

## Repository skills

Use the applicable workflow in [`.agents/skills/`](.agents/skills/) for feature, database, security, test, UI and reporting changes.

For design interviews, use [`grill-me`](.agents/skills/grill-me/SKILL.md) and its [`grilling`](.agents/skills/grilling/SKILL.md) workflow. Use [`teach`](.agents/skills/teach/SKILL.md) for guided lessons and [`wait-what`](.agents/skills/wait-what/SKILL.md) to revisit an unclear explanation. Use [`code-review`](.agents/skills/code-review/SKILL.md) to check a diff against repository standards and the requested behavior.

These skills are adapted from [Matt Pocock’s skills at revision `72188b2`](https://github.com/mattpocock/skills/tree/72188b29f453b07d5759c56e303e1542cb1cea92). The [upstream MIT license](.agents/skills/MATT-POCOCK-LICENSE) is included in the repository.
