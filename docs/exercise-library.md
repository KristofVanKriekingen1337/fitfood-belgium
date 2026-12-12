# Exercise Library operations

## Release and recovery

Coordinate the client, the `exercise-image` Edge Function and migration `20261212090000_exercise_library.sql` during a write pause. Older clients expect scalar instructions and a Dutch label. Back up the entire database with a provider snapshot or a custom-format pg_dump using an operator connection. Back up Storage objects separately. Restore the backup to an isolated environment and check account, exercise, program and workout counts before proceeding. Check the names and global seed matches with the operator before running an import. Keep backups private.

The migration checks for absent English names and stops if any need review. The previous schema already required a nonempty English name. Language cannot be inferred reliably from arbitrary text. Original names remain in `private.exercise_names_backup`. Existing workout JSON keeps historical labels unchanged. New exercise writes, program copies and new workout snapshots use only `name_en`. The legacy unclassified muscle list stays separate. Existing instructions become a single ordered step.

Validate UUID retention by joining the name backup to exercises. Check the following queries for unexpected rows after migration and import.

```sql
select b.id from private.exercise_names_backup b left join public.exercises e using(id) where e.id is null;
select source,source_id,count(*) from public.exercises where source_id is not null group by 1,2 having count(*)>1;
select p.id from public.training_programs p, lateral jsonb_array_elements(p.templates) t,
 lateral jsonb_array_elements(t->'exercises') x
 where not exists(select from public.exercises e where e.id=(x->>'exercise_id')::uuid);
```

For rollback before reopening writes, restore the verified database snapshot, Storage objects and previous frontend and functions together. Recheck counts, UUIDs, names and the ability to start a saved program and read completed sessions. After writes resume, reconcile subsequent activity on a restored copy before cutover. The name backup alone cannot reverse the full migration.

## Operator import

Install the frozen pnpm dependencies with Node 24 and Git. From the repository root run these commands for the local PGlite test database.

```sh
node scripts/exercise-import.mjs
node scripts/exercise-import.mjs --apply
node scripts/exercise-import.mjs --apply
```

The first command validates a pinned checkout and previews changes without modifying the database. The second saves a migrated test snapshot to `supabase/.temp/exercise-catalog/database.tar.gz`. The third checks repeatability. Archive reports before rerunning. The same directory contains dry-run and import JSON, source matches, conflicts, missing steps, missing image lists and a per-file digest manifest. Use a fresh directory after changing migrations. PGlite exercises policy SQL against test tables, with no network Storage service. Never point a browser at the snapshot.

For an authorized Supabase sandbox, apply migrations first. Set server-only `EXERCISE_SUPABASE_URL` and `EXERCISE_SERVICE_KEY` in the operator environment. Do not use Vite variables for credentials. Add `--supabase` to preview against that database. Add `--supabase --stage` to upload cleared objects and prepare a reviewed batch. Administrators open Administration, preview the staged import, inspect matches and protected counts, then confirm the current job ID. A changed job requires a new preview. The alternative operator command `--supabase --apply` writes batches of up to 50 directly. A partial failure can be retried. Never use these commands on production without separate approval.

The source is [Free Exercise DB](https://github.com/yuhonas/free-exercise-db/tree/c8b21064cd8f2f36263125e21edb98eab00286b6). Change the full commit constant only after reviewing the schema and license. Use a clean pinned checkout via `EXERCISE_CHECKOUT` to reuse a download. The importer validates every classification and muscle against the pinned schema, records null equipment as an empty list and keeps the original steps and ordered image metadata. The repository declares the [Unlicense](https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE.md). [Image rights remain disputed](https://github.com/yuhonas/free-exercise-db/issues/13). No source photograph is cleared in this revision.

The rights file maps exact source paths to SHA-256, license and public evidence strings using keys `sha256`, `license` and `evidence`. Only add an entry after verifying copying, redistribution and thumbnail rights and meeting any attribution requirements. Never commit confidential evidence. The database records an evidence digest. Unknown files stay out of hosted image lists. Original JPEGs and WebP thumbnails use immutable digest keys under the original exercise ID in the private `exercise-images` bucket. The UI requests short-lived signed URLs only as needed. The first available image leads the gallery. No client uses GitHub for media.

## Managing exercises

As an active trainer or administrator, choose Create exercise, enter one English name, choose classifications and muscles, add steps, and select tracking fields. Members can browse, favorite and use exercises. Only trainers and admins can manage global entries and their own private entries. Restore original text returns the name, instructions and notes to the version captured when this restriction took effect or when a later exercise was created. It preserves current measurements, images, classifications and rest. JPEG uploads require the Edge Function with `FITFOOD_ALLOWED_ORIGINS` configured. It decodes and re-encodes uploads and limits user folders to 100 files. Removing a reference keeps the object for potential assignment copies. Review unreferenced objects before any privileged cleanup. Image sections and instructions are omitted when absent. Primary and secondary muscles use labeled groups because no validated anatomical artwork is bundled.

Source identity is the pair of source and source ID. Seven reviewed seed mappings require exact original names, equipment, muscles, fields and category. They replace catalog definitions while retaining UUIDs, favorites, rest and measurements. Name similarity alone is reported for review. Updated imports skip customized, reviewed and archived entries, keep new personal entries independent and never delete vanished source IDs.

Tracking proposals use equipment, force, category and name. Assisted, weighted, cardio, hold, band, bodyweight and loaded movements have different defaults. All imports need human review. Open Manage exercises in Administration, inspect the details, edit the measurements and mark reviewed when appropriate. The editor supports manual and unilateral fields. A program can override tracking fields without changing the catalog. Clear a prescribed value before disabling its measurement. Live timer changes and actuals remain separate. The default rest is 90 seconds.

## Catalog cleanup

The management migration archives the 16 remaining original seeds if unchanged and unreferenced by programs. Seven mapped seed IDs are reserved for the importer on fresh databases. The live catalog retains their imported definitions. The library and picker omit review status, source and missing field filters.

## Local validation

The pinned run found 880 valid records, 873 new entries and seven replacements. It retained all 23 seed IDs, with no personal records in the starting fixture. A second import changed zero rows. The source contained seven exercises without photos and five without steps. All 1,746 referenced files decoded. None were published. Production data and deployment were outside the run.
