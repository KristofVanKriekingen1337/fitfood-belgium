# Database design

This is the logical model for the first release. Add executable migrations in dependency order with the corresponding feature and authorization tests. Supabase owns `auth.users`. Application entities use UUID primary keys and foreign keys. Use business-key uniqueness for joins, membership and idempotent events. Add indexes to policy predicates, common foreign keys, owner/date ranges and searchable terms. Use constrained exact decimals for quantities and nutrients.

## Accounts and coaching

```mermaid
erDiagram
    AUTH_USER ||--o| PROFILE : owns
    AUTH_USER ||--|| ACCOUNT_STATUS : has
    AUTH_USER ||--o{ USER_ROLE : holds
    AUTH_USER ||--o{ CONSENT_RECORD : records
    PROFILE ||--o| TRAINER_PROFILE : maintains
    PROFILE ||--o{ TRAINER_APPLICATION : submits
    PROFILE ||--o{ TRAINER_RELATIONSHIP : participates_as_trainee
    TRAINER_PROFILE ||--o{ TRAINER_RELATIONSHIP : participates_as_trainer
    TRAINER_RELATIONSHIP ||--o{ TRAINER_RELATIONSHIP_HISTORY : records
    TRAINER_RELATIONSHIP ||--o{ TRAINER_PRIVATE_NOTE : authorizes
```

| Entities | Keys, ownership and invariants |
| --- | --- |
| `profiles`, `user_preferences`, `account_status` | One per identity. Normalize and uniquely index usernames. Profile stores display name and predefined avatar. Preferences hold locale, timezone, units and feature settings. The profile's hidden menu list defaults to empty and accepts only supported optional links. Account status controls onboarding eligibility, suspension, ban and deletion in progress. Keep email in Auth. |
| `user_roles`, `consent_records` | Unique active role per identity and role type. Every eligible authenticated account inherits trainee access. Trainer and admin are additive grants. Consent stores policy version, action and time with minimal age eligibility evidence governed by the approved policy. |
| `trainer_applications`, `trainer_profiles` | One pending application per applicant. Preserve decisions and their actors. The administrator review query includes the applicant's current username. Directory projects only approved, active trainer profiles and deliberately published fields. |
| `trainer_relationships`, `trainer_relationship_history`, `trainer_private_notes` | Distinct trainer and trainee IDs, with a unique live pair across pending and accepted states. A trainee can cancel a pending outgoing request. The transaction records the transition and updates the trainer's original request notification if it still exists. A later request creates a new relationship ID. History appends previous/new state, actor and time. A note belongs to its author and relationship. |

## Nutrition and habits

```mermaid
erDiagram
    FOOD_CATEGORY ||--o{ FOOD : classifies
    FOOD ||--o{ FOOD_SERVING : defines
    FOOD ||--o{ FOOD_BARCODE : identifies
    FOOD ||--o{ MEAL_INGREDIENT : contributes_to
    MEAL ||--o{ MEAL_INGREDIENT : contains
    PROFILE ||--o{ FOOD_DIARY_ENTRY : owns
    FOOD o|--o{ FOOD_DIARY_ENTRY : source
    MEAL o|--o{ FOOD_DIARY_ENTRY : source
    FOOD_DIARY_ENTRY ||--o{ FOOD_DIARY_COMPONENT : snapshots
    PROFILE ||--o{ NUTRITION_TARGET_HISTORY : configures
    PROFILE ||--o{ WATER_ENTRY : records
    PROFILE ||--o{ USER_HABIT : owns
    USER_HABIT ||--o{ HABIT_COMPLETION : tracks
```

| Entities | Keys, ownership and invariants |
| --- | --- |
| `food_categories`, `foods`, `food_favorites`, `food_reports` | The catalog keeps serving and link arrays in JSONB and barcodes in a text array on each food. Category aliases use `mapped_to` to retain older IDs. `save_food` accepts nutrients for `reference_amount` and stores per-100 amounts, including optional fiber, sugar and salt. Older clients supply per-100 amounts and retain omitted additional nutrients. Diary and meal snapshots still contain six values. Foods have creator, translations, optional brand, archive state and basis of grams or millilitres. Keep optional nutrients nullable, enforce nonnegative values and check known fat components against total with documented rounding tolerance. Preserve barcode leading zeros and index normalized lookup. Serving amounts use the food basis or an explicit conversion. Favorites are unique per user and food. Duplicate detection informs creation. Reports retain reporter and moderation state. Purchase links permit HTTP(S). |
| `meals`, `meal_ingredients` | Owner, visibility and positive portion count. Ingredient rows hold normalized quantity and source reference. Community access uses a limited projection of explicitly published meal fields and permitted food details. A copy creates independent editable rows. |
| `food_diary_entries`, `food_diary_components`, `food_diary_comments`, `food_diary_day_comments`, `custom_food_categories` | Subject owns the row, actor IDs track creation and editing. Diary rows distinguish food, meal and one-off sources; optional surviving source references support navigation. Entries preserve local date, time, capture timezone, quantity, unit, status and snapshot. Component snapshots preserve the historical nutritional contribution of meal ingredients. Comments attach to an entry or to a subject and local date. |
| `diary_day_tags` | One row per owner, local diary date and tag. Only the active owner can read, add or remove a tag. Tags are included in the owner's export and removed when their account is deleted. |
| `nutrition_target_history`, `water_entries` | Append effective-dated target revisions containing previous and new values, actor, optional reason and stable order within the same effective date. Water has positive millilitres, occurrence timestamp and local date. |
| `habit_templates`, `user_habits`, `habit_completions` | Default suggestions are catalog data. Personal habits have a name and display order. Sparse completion rows use a unique habit and local-date pair. Confirmed deletion cascades to completions. |

Diary snapshots contain the source label, basis, conversion used, quantity and nutrient inputs. Timing or notes edits preserve all nutrition values. Quantity edits use the stored basis. An explicit refresh replaces the basis in an audited mutation when applicable. Meal component snapshots support food-contribution reports after the meal changes. Source archives preserve snapshots, and allowed source deletion can clear provenance references without deleting history.

Diary entry writes are restricted to the active diary owner. Accepted trainers can still read entries under the coaching relationship policy. Historical entries and attribution remain available.

For measured food diary entries, `quantity` stores the total in grams or milliliters and `portion_count` stores the independent portion count. `portion_size` records a selected size name when applicable. Editing a legacy entry's measurements derives the per-gram or per-milliliter values from its saved nutrition snapshot. Copies carry the measured amount, portions and snapshot.

Resolve each target on a report day using the latest revision effective on or before that local date. Ordinary target changes use the subject's current or a future local date. Keep changes serial and deterministic when edits or retries overlap. Planned entries are filtered out of actuals. No entries produce missing observations. Unknown components keep a known subtotal and a partial flag where useful. An explicitly logged zero remains an observation. Daily averages count observed days and disclose the denominator and partial data.

## Training, progress and platform

```mermaid
erDiagram
    PROFILE ||--o{ TRAINING_PROGRAM : owns
    TRAINING_PROGRAM ||--o{ WORKOUT_TEMPLATE : contains
    WORKOUT_TEMPLATE ||--o{ WORKOUT_TEMPLATE_EXERCISE : orders
    EXERCISE ||--o{ WORKOUT_TEMPLATE_EXERCISE : references
    WORKOUT_TEMPLATE_EXERCISE ||--o{ PRESCRIBED_SET : prescribes
    PROFILE ||--o{ WORKOUT_SESSION : logs
    WORKOUT_TEMPLATE o|--o{ WORKOUT_SESSION : source
    WORKOUT_SESSION ||--o{ WORKOUT_SESSION_EXERCISE : contains
    WORKOUT_SESSION_EXERCISE ||--o{ WORKOUT_SESSION_SET : contains
    WORKOUT_SESSION_SET ||--o{ PERSONAL_RECORD : provides_evidence
```

| Entities | Keys, ownership and invariants |
| --- | --- |
| `exercises`, `exercise_favorites` | [Exercise Library](exercise-library.md) uses UUIDs, ordered arrays and a unique source identity. Members manage favorites. Active trainers and admins manage global and own exercises. Private original text snapshots support scoped restoration of names, instructions and notes. Review records, backup names and staged imports are private. |
| `training_programs`, `workout_templates`, `workout_template_exercises`, `prescribed_sets` | Ordered tree with optional program duration, warm-up, cooldown, deload, notes, alternatives and rest. Typed measurement payloads use known fields, canonical units and DB validation. Assign or duplicate with a transaction that deep-copies rows and preserves only safe provenance. Assignment review uses a compact change log and preserves the distinction between trainer instructions and trainee notes. |
| `workout_sessions`, `workout_session_exercises`, `workout_session_sets`, `workout_comments` | Owner, status, duration, local workout date, revision and canonical timestamps. Snapshot exercise labels, applicable fields and prescribed values. Store actual values separately, with explicit pending/completed/skipped status. Extra sets carry no prescription. Substitutions preserve the original prescription and link the actual exercise independently. |
| `personal_records`, `measurement_types`, `body_measurements`, `goals` | Records reference valid workout and set evidence. Body measurements have an owner, type, canonical unit and timestamp, with user-owned custom types. The coaching entry function derives the owner from the active relationship and audits the trainer's insert in the same transaction. New goals store a title, description, date and optional reward (up to 250 characters). Only archived goals can have a completed or failed outcome. Restore clears the outcome and preserves the reward. Historical tracking values remain in existing rows and exports. |
| `achievement_definitions`, `user_achievements`, `xp_events` | Version supported rule definitions. Reward through trusted evaluation with a unique award key and an idempotent correction policy when evidence changes. Treat levels and titles as derived from validated awards and user settings. The owner-only my_achievements RPC derives progress from current evidence. Private goal_decisions stores when the current outcome was set and consumed_plans marks transitions from planned to consumed. Both cascade with their source and clear on reversal. Older completed goals count for first completion and reward badges, without inventing timestamps or plan transitions. |
| `notifications`, `dashboard_preferences` | Notifications belong to a recipient, contain localized event keys and minimal routing data, and optionally bind to a live coaching relationship for sensitive links. Preferences store owned widget ordering and visibility. |
| `audit_logs`, `support_access_grants` | Append-only actor, action, resource, subject, changed field names, timestamp and reason when required. Audit status decisions and support access. Support grants have a distinct requester and approver, target, resource scope, expiry and revocation. |

Use explicit ownership on resource roots and scope children through parents with indexed joins. Use composite foreign keys or validated write functions where related rows must share the same subject. For privately owned exercises used in assigned programs, copy the required definition into trainee-owned exercise data with the appropriate visibility. Keep workout snapshots independent of catalog, program and workout template changes. Use revision checks on autosaves to reject stale edits. A rest timer uses a deadline or remaining time rather than interval counts.

Treat date filtering and ordering as explicit contracts. Store timestamps as `timestamptz` and preserve local diary, workout and habit dates where the product groups by user choice. Use inclusive lower and exclusive upper bounds for timestamp ranges. Completed sets only feed workout performance, and personal records use comparable exercise variants, field semantics and units. Version or recompute derived reports, records and awards when confirmed source evidence changes.

## Write boundaries and retention

`trainee_coaching_info` holds two bounded text fields owned by the trainee. `trainee_coaching_info_shares` ties access to individual relationships. `coaching_messages` is readable only within an active connection. The send function assigns the author and creates attached videos atomically, deduplicating retries by author and client UUID. Only incoming messages can be marked read. `coaching_videos` holds a YouTube identifier, optional title, recording date and optional opening comment. Older rows without an author belong to the trainee. Removing a video thread leaves the original chat text intact.  `coaching_video_comments` holds author-attributed replies. Thread deletion cascades to its replies. Account deletion follows the account and relationship foreign keys. The personal export includes the trainee's info, outgoing shares, and videos, messages and comments authored by the requester.

`my_trainees` returns paginated identity summaries for the caller's active accepted trainees. Video and reply inserts create notifications for the other participant in the same transaction. The notification references its thread by foreign key and contains a generic event. Video notification reads require current relationship access, and removing the thread removes its notifications.

- Perform role approvals, relationship transitions, target changes, snapshot writes, diary copies, program assignment, workout corrections and audited coaching mutations in authorized transactions. Read current grants and status, validate every affected row, restrict supplied fields and write linked audit and notification events together. Use locks or revision checks on contested transitions and prevent duplicate retries.
- Close relationship and account access from the policy predicate once the transaction commits. For privileged writes that can overlap revocation, serialize on the relevant access state so a write cannot use a grant after it is revoked. Preserve trainee-owned data on disconnect and retain only provenance that can be shown safely.
- Define deletion behavior for each foreign key. Cascade disposable owned rows, restrict destructive deletes of referenced definitions, and use nullable or anonymized provenance where approved. Preserve only retention-approved records after account deletion. See [privacy and operations](../SECURITY.md#privacy-and-operations).

## Trainer dashboards

Trainer presets and per-connection configurations live in private tables. The server verifies the active trainer and exact relationship before reading metrics or managing assignments. Assignment requests deduplicate retried creates. Both program editors share the same validator. Removing an assigned program archives the independent copy.

Periods include both endpoints in the trainee time zone. Frequency counts completed workouts per seven days. Adherence compares finished workouts with started sessions. External volume sums repetitions × external weight across completed sets. Nutrition percentages average daily intake divided by the effective target on fully recorded days. Food logging counts days with consumed entries. Habit rates use eligible days from creation. Workout goals count completed sessions from creation through the deadline. Goal counts and progress are current or lifetime figures. Missing measurements remain null.
