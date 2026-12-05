# Implementation backlog

Phase 0 established the design baseline. Use the [product specification](docs/product-spec.md) for detailed behavior and the [contributor guide](AGENTS.md#definition-of-done) for completion criteria. Section numbers below refer to the product specification.

## Implementation status

| Phase | Current implementation and remaining acceptance work |
| --- | --- |
| 0–1 | Git baseline, bilingual app shell, dependency lock, local Supabase config, Pages workflow and automated checks are in place. Validate the complete disposable stack and CI jobs on a Docker-capable runner and generate the Supabase schema types from that stack. |
| 2 | Email authentication, optional OAuth, adult attestation, profile settings including personal menu visibility, trainer applications with usernames in the admin review list, additive role grants and account moderation are implemented. Hosted confirmation and password sign-in were verified. Browser tests cover expired link recovery through password sign-in. Verify hosted password reset and enabled OAuth providers. |
| 3 | Food CRUD, metadata, search, numeric comparisons, favorites, reports and camera/manual barcode input are implemented. Saved sizes have separate name and amount fields. Barcodes and purchase URLs are optional. Finish catalog moderation UI, duplicate review and device-camera validation. |
| 4 | Diary planning, historical snapshots, private day tags, date and entry copying, meals, water, target history and habits are implemented. Food logging accepts editable portions and measured totals. Finish entry shortcuts, advanced bulk diary actions and checklist integration into the diary. |
| 5–6 | Exercise catalog and private exercises, program templates, exercise drag ordering, workout start/resume, autosave, explicit set outcomes, history, rest timer and historical edits are implemented. Finish full taxonomy/filtering, substitutions, prior-performance display and program metadata. |
| 7 | Trainer discovery, searchable coach connections, an archive for cancelled incoming requests, cancellation for pending outgoing requests, scoped trainee details, independent program assignments, basic diary and target changes, workout corrections and author-only notes are implemented. Finish shared comments, trainer profile editing and the full set of trainee management workflows. |
| 8 | Nutrition and training reports, records and body measurements are implemented with date filtering and accessible tables. Connected trainers can view a trainee’s reports and record new body measurements. Finish multi-series and cross-metric charts, food contribution views, extended movement metrics and trainer measurement editing. |
| 9 | Personal goals with a title, description and deadline, opt-in achievements, XP and core coaching notifications are implemented. Finish dashboard customization, global search, supported rules and notification coverage. |
| 10 | Role and status administration, aggregate statistics, own exports, activity history and confirmed self-service deletion from Profile and Data and privacy are implemented. Finish approved terms/consent/retention, support-access workflow, catalog administration and complete demo fixtures. |
| 11 | The static build, embedded SQL and production-build browser smoke tests passed locally. The smoke tests cover desktop and mobile Chromium, Firefox and WebKit with fixture responses. Run real Auth/PostgREST, Edge Function, device-camera, broader browser and accessibility, load and production release checks before launch. |

## Phase plan

| Phase | Delivery slices | Depends on | Acceptance gate |
| --- | --- | --- | --- |
| 0 · Planning | Inventory, Git baseline, architecture, entity model, permission matrix, risks, test plan and six repository skills | Empty workspace | Review the versioned documents and skills before initiating foundation work. |
| 1 · Application foundation (§§2–9, 41–42, 49–52) | Scaffold React, strict TypeScript and Vite. Add Tailwind, shadcn/ui, Lucide, routes, theme, EN/NL namespaces, Supabase client and local configuration. Establish lint, format, Vitest, Testing Library, pgTAP, Playwright, axe and GitHub Actions. | 0 | Build at root and project base. Open and refresh a hash route, switch EN/NL, use desktop and mobile navigation by keyboard, boot the disposable stack, and run a test for each available test runner. Show reachable, implemented routes. CI gates Pages deployment. |
| 2 · Accounts and authorization (§§10–12, 15, 44–47) | Register, verify, sign in/out, recover, restore session and update profile. Add optional Google/Discord, onboarding eligibility, roles, approval/rejection/revocation, suspension and moderation RPCs. Establish the base audit and authorization primitives. | 1 | Verify email and reset using local mail, test provider-disabled mode, check role independence, and reject self-promotion, self-approval, account bypass and ownership transfer against real local APIs. |
| 3 · Food database (§§16–19) | CRUD, localized categories, servings, URLs, favorites, reports and duplicate hints. Add indexed search, comparison and sorting, filters and lazy camera scanner with manual fallback. | 2 | Foods are searchable after creation. Creator and moderation permissions hold. Missing and zero values produce safe ratios and filter results. Barcode denial and teardown work. |
| 4 · Nutrition tracking (§§20–25) | Diary logging, copying, planning and conversion to consumed. Targets and effective history, meals and sharing, water entries, habit checklist and streaks. Establish owner-only comment and mutation interfaces ahead of coaching. | 2–3 | Food and meal snapshots survive source edits. Planned entries are excluded from actuals. Quantity edits use the stored basis. Targets resolve by effective day. Habits use explicit local dates. |
| 5 · Training foundation (§§26–30) | Seed localized exercise catalogs and associations. Private exercises, dynamic measurements, programs, workout templates, prescribed sets, ordering, duplication and alternate exercises. | 2, after 4 | A user creates, duplicates, reorders and archives a program with valid typed fields. Keyboard ordering works. Private exercises remain private. |
| 6 · Workout execution (§§31–32) | Start from template/history/empty, snapshot prescriptions, log and resume sets, manage rest timer, add extra sets and edit history. Add revision checks and correction audit primitives. | 5 | Verify prescribed versus actual values, completed-only totals, extra sets, background timer, autosave recovery, edit/delete and historical stability after program edits. |
| 7 · Coaching (§§11–14, 20–25, 30–32, 45) | Directory, requests and relationship history, notification delivery for core events, role-aware dashboards and trainee context. Add relationship-scoped diary, targets, meals, habits, programs and workout actions, shared comments and private notes. | 2, 4, 6 | Use one trainee and two trainers to test request, accept, disconnect and revoke, including direct API. Check notification visibility, note isolation, audit attribution and independently assigned programs. Enable access only for resources and operations validated in this phase or a later phase. |
| 8 · Reporting and measurements (§§33–37) | Nutrition charts and food contributions, exercise performance, comparable records, body measurements and cross-metric charts, trainer views, drill-downs and accessible tables. | 4, 6, 7 | Date and unit boundaries, historical targets, missing data and partial observations render correctly. Edits and deletions recompute records. Report data, links and exports respect permissions. |
| 9 · Engagement (§§38–42) | Goals, achievements, XP, levels and titles, dashboard customization and full notification center. | 4, 6–8 | Existing data drives widgets. Ineligible events earn no XP. Awards are idempotent and corrections recalculate affected evidence. Private link targets revoke correctly. Goals and widgets work in EN/NL. |
| 10 · Administration and privacy (§§45–48, 53) | Admin user and catalog management, content reporting, aggregate usage and audit review. Add support access, consent and legal pages, export, deletion and retention; complete fictional demo fixtures. | 2–9 | Verify independent support approval, expiry, revocation and audit; no broad admin access to fitness data. Exercise exports and retried deletion on test accounts. Keep demo accounts out of production. |
| 11 · Production readiness (§§49–53, 56) | Security, accessibility, performance and browser review, complete regression suite, versioned migrations and release rehearsal. Review auth, email, configuration, policies, cost and deployment access. | 1–10, reviewed production targets and policies | Required checks pass on a clean environment. Desktop and mobile journeys pass across required browsers. Review quotas and retention. Verify the Pages site and Auth redirects only on an authorized deployment. |

Deliver small Git commits per slice and update this table when its criteria are verified. Put foundational permissions and transactional contracts in place before exposing feature mutations. Keep future nav items hidden until their workflow ships.

## Regression acceptance checks

| Introduce in | Scenario and expected result |
| --- | --- |
| 4 · Nutrition history | Editing a food's definition preserves past logs. A notes/time edit preserves the snapshot. Resizing uses its original basis until an explicit refresh is requested. |
| 4 · Meals | Editing meal ingredients preserves the logged meal and original ingredient contributions. |
| 4 and 8 · Targets | Change protein after the first target's effective date. Verify each historical day uses that day's target in both data and report. |
| 4 and 8 · Planned and missing data | Exclude planned entries, show no-log days as missing and distinguish logged zero and partial nutrients. |
| 4 · Habit streaks | Complete consecutive local dates spanning UTC midnight or a daylight-saving transition and verify the streak. |
| 6 · Prescription | Prescribe 12 reps, log 8, and verify both values persist independently in the session and the template stays at 12. |
| 6 · Completion and extra sets | Prefilled pending or skipped sets contribute no performance. Completed extra sets contribute and leave the program unchanged. |
| 7 · Revocation and multiple trainers | Pending trainer has no access. Accept two trainers, then disconnect one. Deny the disconnected trainer in UI and direct API and preserve access for the other. Repeat for account suspension and trainer revocation. |
| 7 · Program copies | Assign identical programs to two trainees and edit one. Verify the other trainee and the source program are unchanged. |
| 7 · Private notes | A second trainer or the trainee cannot read the author's private note. Disconnect the author and verify access ends immediately. |
| 8 · Record corrections | Edit or delete the workout supporting a personal record. Recalculate using the best remaining compatible completed set and confirm valid provenance. |
| 2–10 · Authorization and privacy | Allow and deny each affected read/write operation. Include anonymous and unrelated actors, cross-owner writes, report leakage, forged role/XP/audit events and unauthorized support access. |

## First implementation increment

After the Phase 0 review, establish the pinned build and test toolchain, add the bilingual accessible navigation shell, then wire local Supabase and Pages-safe routing. Validate the shell at the repository base path before beginning account features.
