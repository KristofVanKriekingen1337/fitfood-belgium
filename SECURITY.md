# Security design

## Permissions

An eligible signed-in user can act as a trainee for their own data. Trainer and admin are additive, server-managed roles. The matrix applies to active accounts. `R` means read, `C` create, `U` update, and `D` delete or archive when the feature supports it. A dash means no access in that capacity. Read scopes cover lists, individual records, reporting, search, exports and joined data.

| Resource or action | Owner or participant | Other active account | Approved trainer of this trainee | Administrator in admin capacity | Support grant holder |
| --- | --- | --- | --- | --- | --- |
| Profile and preferences | R/U of own editable fields | Published trainer profile only | R of selected trainee identity and activity summary | R of administrative identity/status fields | Scoped R through support workflow |
| Role, status and eligibility | R of own status and capabilities, approved onboarding transition | — | — | R and allowed audited role/status transitions | — |
| Trainer application and profile | Submit, read own decision, update own approved profile | R of approved trainer directory fields | Same as owner for their own trainer profile | Review, approve, reject or revoke | — |
| Coaching relationship | Trainee requests and can cancel a pending outgoing request. Both participants read own history and disconnect. | — | Invited trainer accepts/rejects pending request | Review related audit metadata | — |
| Food catalog and linked details | C/R/U/D for own definitions, report any visible food | R of active foods, C of own, report | Same as other active account | R/U/D of catalog, moderate reports, manage categories | — |
| Favorites and private diary categories | C/R/U/D for own | — | R of categories shown with trainee diary entries | — | Scoped R if included in granted area |
| Private meals and program trees | C/R/U/D | — | C/R/U/D within trainee scope, including assignment copies | — | Scoped R through support workflow |
| Community meals | Publish/unpublish intentionally shared fields | R of published projection, copy into own meals | Same community access plus scoped trainee access | Same community access through personal role | — |
| Diary entries, water and nutrition targets | C/R/U/D on entries, append target changes | — | R of diary entries and water, append target changes for trainee | — | Scoped R through support workflow |
| Diary day tags | C/R/D for own | — | — | — | — |
| Shared diary and workout comments | R of comments on own data, applicable own comment actions | — | R of shared comments, C and own comment actions | — | Scoped R only if expressly included |
| Habits and completions | C/R/U/D | — | R and manage assigned or trainee habits, see completions | C/R/U/D for global suggestions and categories | Scoped R through support workflow |
| Private exercises and their measurement fields | Read own. Only active trainers and admins create, edit, restore text or archive their own exercises. | — | R of trainee exercises needed for coaching | — | Scoped R through support workflow |
| Exercise favorites | C/R/D own | — | — | — | — |
| Exercise images | Active trainers and admins upload through the validated service. Read own uploads | Read signed images of visible exercises | Read images through exercise access | Same exercise visibility | — |
| Staged exercise imports | — | — | — | Preview and apply a service-staged import by ID | — |
| Global exercises and reference catalogs | R | R. Active trainers can create, edit, restore text and archive global exercises. | Same as other active account | Manage global exercises and reference data | — |
| Workout sessions and sets | C/R/U/D through workout workflows | — | R, comment and audited historical corrections | — | Scoped R through support workflow |
| Measurements, goals, reports, records and achievements | C/R/U/D for own measurements and goals, R of derived data | — | C/R of trainee measurements, C/R/U/D for trainee goals, R of permitted trainee reports and progress | Manage rule definitions and read aggregate platform counts | Scoped R through support workflow |
| XP ledger and award issuance | R of own awards, no direct writes | — | R of permitted trainee achievement progress | Manage supported rules and reward amounts | — |
| Trainer dashboard | Trainer-only presets and relationship-specific preferences | — | Read authorized summaries and edit own preferences for active connections | — | — |
| Private coaching notes | No trainee access | — | C/R/U/D by author with active accepted relationship | — | — |
| Trainee coaching info | C/R/U of own info and C/R/D of per-relationship shares | — | R only when explicitly shared on the current accepted relationship | — | — |
| Coaching chat | Read and send within an active relationship, acknowledge incoming messages | — | Same as participant | — | — |
| Coaching videos and replies | Trainee C/R/D of own threads. Both participants C of own replies while active. Trainee retains R of conversation after disconnecting. | — | C/R of threads and replies for active relationships | — | — |
| Notifications | R, mark read and delete own. Video notifications also require the current active relationship. | — | Same rights to own notifications | — | — |
| Audit records and support grants | R of filtered changes affecting the account | — | Same rights to changes affecting their own data | R of minimal audit fields, controlled grant review | R of own grant scope and expiry |
| Data export and account deletion | Request own export or request deletion with confirmation and reauthentication | — | — | Use administrative account status workflows | — |

Unauthenticated visitors can load the site, read public legal pages and use Auth entry points. They receive no application data from protected tables or functions. Ineligible, suspended, banned or deletion-pending accounts have no ordinary app access even with an unexpired session. Any permitted account recovery, appeal or privacy action uses a narrowly scoped path.

Trainer privileges require an approved trainer role and current active status for both participants, plus a matching accepted relationship. Withdrawing any prerequisite removes access from fresh database operations after the change commits. Disconnecting one trainer preserves access for other eligible trainers. Former-trainer notifications can retain a generic outcome where appropriate. Gate detailed content and target links by current relationship access.

Keep chat, coaching info and video conversations out of the trainer directory, support grants, and notification or audit payloads. Video notifications store a generic event and a protected reference to the thread. Treat the YouTube identifier as private app data. Only current active participants can read or send chat, and only the recipient can acknowledge messages. YouTube receives the video ID for thumbnails and privacy-enhanced embedded playback. External viewing is also available. YouTube controls access outside FitFood, so a copied Unlisted link remains usable according to the uploader's YouTube settings.

## Enforcement

- Keep internal tables and authorization helpers outside exposed API schemas where feasible. Grant only the required operations. Enable RLS on exposed tables and validate every verb with role-appropriate policies. Use both current-row and proposed-row checks for updates. Derive actors from the authenticated identity. Protect subject, owner, role, audit and snapshot columns from direct client edits.
- Resolve status, role and relationship in PostgreSQL for each protected operation. Treat token claims and browser route guards as insufficient evidence for current permissions. Test cross-subject foreign keys, child tables and nested reads. Use invoker views where appropriate, and scope aggregate, projection and RPC reads before accessing protected sources. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)
- Use invoker functions by default. Where a definer is needed, use an explicit secure search path, qualified relations, restricted execute grants and validation of actor, subject, affected rows and state transition. Write audit and notification records through trusted paths. Handle partial failure transactionally.
- Apply standard input validation and sensible limits on search, pagination and mutation payloads. Treat user-generated text as plain text. Validate external URLs and make external navigation safe. Rate-limit abuse-prone routes and use generic outcomes where account enumeration is possible. Keep auth callbacks allowlisted and do not log codes or tokens.
- Only the public Supabase URL and publishable key belong in the static build. Keep privileged keys in managed server environments. Use least privilege for GitHub Actions, pin workflow dependencies and isolate production deployment from untrusted pull request code.

## Privacy and operations

Goal rewards and outcomes remain owner-managed. Only the assigning trainer can edit tracked goal details, manage assigned programs or release assigned habits, and only through a currently accepted relationship. Releasing a habit preserves its completions. Pending and archived roster entries expose identity and connection status only.

The [implementation backlog](BACKLOG.md#implementation-status) tracks security designs that still require implementation and release checks. Current documents describe the permission model that the application is being built toward.

Support grants are an exceptional read path. Require a legitimate reason, a specific subject and explicit resource scope, a separate authorized approver, expiry and immediate revocation. Record grant lifecycle and each privileged access before returning data. Exclude private notes from this workflow. Access to notes for a legally required request goes through the designated privacy process.

Audit role and status changes, relationship transitions, target changes, coaching writes and support access. Store minimal metadata instead of copying sensitive content. Show users an actor-attributed history for relevant changes to their own data. Exclude note contents and private-note metadata from user-facing audit feeds. Clients cannot insert, rewrite or delete audit events.

Account exports use a scoped function that filters all resources by the authenticated owner. The current deletion function requires an explicit confirmation, a recent authentication method and a current session before asking Supabase Auth to delete the identity. Database foreign keys cascade owned data and remove attribution from retained catalog contributions. Validate this behavior in the disposable stack against the approved retention policy before enabling the function for users.

Publish reviewed privacy and terms pages, version consent records and keep the production minor-registration switch disabled until Belgian and European requirements are verified. Final consent, age verification, retention, support and deletion policies require operator approval before launch. Avoid third-party tracking and keep camera footage on the device.
