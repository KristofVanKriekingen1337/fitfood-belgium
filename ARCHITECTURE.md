# Architecture proposal

## Application and deployment

GitHub Pages serves the Vite build. The React app calls Supabase Auth and a limited PostgREST API over HTTPS using the project's publishable key. PostgreSQL handles authorization, atomic changes and reporting queries. Use Edge Functions for operations that need privileged external APIs, such as deleting a Supabase Auth identity. The browser does its own rendering and barcode decoding.

```mermaid
flowchart LR
    P[GitHub Pages] -->|Static assets| B[React browser app]
    B -->|Sign in and session| A[Supabase Auth]
    B -->|Scoped reads and writes| D[PostgREST and PostgreSQL RLS]
    B -->|Verified user request| E[Supabase Edge Functions]
    E -->|Authorized privileged operations| A
    E -->|Scoped transactions| D
```

- Route modules load on demand. React Hook Form and Zod manage input, TanStack Query manages bounded reads and invalidation, and domain modules group behavior by feature. Keep session, active subject, role and relationship in the query key or cache lifecycle where relevant. Clear private queries on actor changes and evict trainee data when coaching access changes or a protected read is denied. Avoid persistent browser caching of fitness data.
- Dashboard, Nutrition, Training, Progress, Coaching, Administration and Account get separate route groups as workflows ship. Coaching routes carry an explicit trainee context and display it while viewing or editing trainee data. The trainer roster requests up to 25 authorized dashboard summaries per call. Presets are copied when a relationship is accepted. A preview uses the same server calculations without saving. Active coaching conversations use relationship-scoped keyset pagination and five-second foreground polling. Shared videos reuse dated feedback threads. Global search queries only the authorized resources for that context. Navigation reflects available workflows.
- Use React Router hash routes for deep links. Build with base `/<repository>/` for a project site or `/` at an origin root. Return authentication to the actual static application entry URL, process the expected callback parameters before navigating to the hash route, and remove sensitive callback parameters before rendering unrelated content. Configure exact production redirects. Test email verification and recovery from another browser, OAuth cancellation and direct refresh at the project base. [Vite static deployment](https://vite.dev/guide/static-deploy.html#github-pages) · [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls)
- Use a separate production Supabase project. Development and CI use a disposable local stack, synthetic data and a local email catcher. Keep one persistent fictional demo account per logical role, with the trainer also having personal data, and create extra identities only within tests. Catalog and demo seeds have separate entry points. [Supabase local development](https://supabase.com/docs/guides/local-development)
- Pin the package manager and commit its lockfile. Start with pnpm, which is available in this workspace. Check runtime compatibility, active maintenance and the dependency tree before adopting packages. Load heavier tools such as Recharts and the scanner with their feature routes. Prefer indexed, paginated queries and bounded server-side aggregation when the source dataset would be expensive to retrieve. Use notifications with scoped unread polling initially.

## Interface

Use the approved palette as semantic CSS variables and map it into Tailwind and shadcn/ui. Use black text on lime controls and verify contrast for any color combination that carries text.

| Token | Value | Token | Value |
| --- | --- | --- | --- |
| Primary | `#6DFF01` | Hover | `#59D900` |
| Glow | `#8AFF33` | Background | `#090909` |
| Secondary surface | `#1E1E1E` | Card | `#151515` |
| Border | `#292929` | Accent | `#A855F7` |
| Accent light | `#C084FC` | Accent surface | `#1B1225` |
| Text | `#F5F5F5` | Muted text | `#A3A3A3` |
| Error | `#EF4444` | Warning | `#F59E0B` |
| Information | `#60A5FA` | | |

Use a collapsible desktop sidebar, touch-friendly mobile menu and narrow-screen forms that fit the viewport. Keep animations subtle with a reduced-motion mode. Provide clear errors, skeletons and useful empty states. Use text labels and accessible table alternatives for charts. Target WCAG 2.2 AA.

Default to English, metric units and Europe/Brussels. Store each user's selected English or Dutch locale, IANA timezone and display units. Use i18next for interface strings and locale-aware formatting for date, time and numeric output. Keep measurements in canonical metric units and use stable local dates for historical reporting.

Profile, Food Diary, Daily Habits, the exercise catalog, personal training screens, personal Progress, Goals and Achievements share the Basic and Fancy appearance preference. Store the cosmetic choice in Supabase Auth user metadata and validate it with a Basic fallback. Both layouts use the same domain queries, mutations and editors.

## Testing and GitHub Actions

| Layer | Planned checks |
| --- | --- |
| Vitest | Nutrition and serving math, snapshots, effective targets, unit and date conversion, workout aggregates, records, habits, goals and idempotent XP. Target at least 80% meaningful business-logic coverage. |
| React Testing Library | Forms, validation, recovery, empty and loading states, food, workout, habits, reporting and role-specific interactions. |
| pgTAP and direct API | Schema constraints, grants, RLS verb coverage, actor/subject boundaries, ownership immutability, atomic mutations, account transitions and audit records. Use real local auth identities for API integration where session behavior matters. |
| Playwright and axe | Exercise primary workflows for each logical role with Chromium, Firefox and WebKit as appropriate. Cover keyboard flows, mobile layouts, Pages subpaths and real local registration, reset and coaching revocation. |
| Pull requests and main | Install locked dependencies, type check, lint, check format, run applicable tests and vulnerability checks, and build production assets. |
| Production Pages | Deploy only validated main artifacts through the Pages environment after authorized release. Production configuration uses a separate public Supabase URL and publishable key. Review and apply production database changes separately. |

Use local and CI checks as phase gates. The [backlog](BACKLOG.md#regression-acceptance-checks) lists the minimum behavior-driven scenarios to add as each workflow lands.

Fast local database tests load the actual migrations in embedded PostgreSQL with synthetic Auth identities and roles. The full-stack CI job runs pgTAP and authenticates temporary users against disposable Supabase, including the mail catcher. Browser tests use request fixtures to cover frontend routes independently. The [backlog](BACKLOG.md#implementation-status) tracks the remaining real-environment checks and features.

## Risks and open decisions

| Risk or dependency | Response and verification |
| --- | --- |
| Local database environment | Git, Node and pnpm are available. No Supabase CLI or Docker-compatible engine was detected on PATH. Add the CLI as a dev dependency and validate the stack on a supported development host or CI. Require passing database tests before merging changes that depend on the stack. |
| Deployment targets | The repository has no Git remote and no production site or Supabase project is configured for it. Keep the Pages base configurable and defer exact origin, project IDs, environment protection and deployment until targets and authorization exist. |
| GitHub Pages header controls | Test the actual production response. Document which protections the host sends and which require hosting-level control. Use a compatible meta CSP where possible, restrict client dependencies and treat missing required protections as a release decision. |
| Email and route handling | Prove local verification, cross-browser recovery and password resets against the deployed URL shape. Verify production SMTP delivery, quotas and sender setup before public registration. Optional OAuth ships behind configuration. |
| Private data leaking through read models | Test joins, reporting, community projections, stale sessions and notifications using unrelated, pending and revoked actors. Use fresh database role, status and relationship checks. |
| Historical drift and concurrent edits | Store immutable snapshot bases and prescribed data and use atomic workflows with retry and concurrency tests. Group reports by the intended local date and handle missing values explicitly. |
| Browser camera and mobile input | Require a secure context, test permission denial and teardown on mobile, and always provide barcode text entry. Keep footage in the browser. |
| Sensitive data and minors | Gate eligibility in the database with a configurable adult-only production default. Legal review must establish the age gate, required notices, processing basis, retention and deletion rules before public launch or any minor onboarding. |
| Free-tier budget | Measure representative query load, storage and email delivery. Verify current plan limits for the chosen services before release. Defer paid services to an explicit decision. |

See the [database design](docs/database.md) for retention of historical values and the [permission matrix](SECURITY.md#permissions) for business rules enforced at each data boundary.
