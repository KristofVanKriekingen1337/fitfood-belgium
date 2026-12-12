import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, mkdtemp, lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { PGlite } from "@electric-sql/pglite";
import { migrate } from "../tests/database/fixture.ts";

const repository = "https://github.com/yuhonas/free-exercise-db";
const commit = "c8b21064cd8f2f36263125e21edb98eab00286b6";
const folder = "supabase/.temp/exercise-catalog";
const snapshot = join(folder, "database.tar.gz");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
async function retry(fn) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === 3) throw error;
      await delay(500 * attempt);
    }
  }
}
async function checkout() {
  let root = process.env.EXERCISE_CHECKOUT;
  if (!root) {
    root = await mkdtemp(join(tmpdir(), "fitfood-exercises-"));
    execFileSync("git", ["init", "-q", root]);
    await retry(() =>
      execFileSync("git", [
        "-C",
        root,
        "fetch",
        "--depth=1",
        repository,
        commit,
      ]),
    );
    execFileSync("git", ["-C", root, "checkout", "-q", "--detach", commit]);
  }
  const git = (...args) =>
    execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  if (
    git("rev-parse", "HEAD") !== commit ||
    git("status", "--porcelain", "--untracked-files=all")
  )
    throw Error("Expected clean pinned checkout");
  return root;
}

// Read enums from the pinned draft-04 schema. Validate every array item.
export function validator({ properties: p }) {
  const options = (property) => z.enum(property.enum.filter(Boolean));
  const muscle = options(p.primaryMuscles.items[0]);
  return z.object({
    id: z.string().regex(new RegExp(p.id.pattern)),
    name: z.string().min(2).max(100),
    force: options(p.force).nullable().default(null),
    mechanic: options(p.mechanic).nullable(),
    equipment: options(p.equipment).nullable(),
    level: options(p.level),
    category: options(p.category),
    primaryMuscles: z.array(muscle).max(30),
    secondaryMuscles: z.array(muscle).max(30),
    instructions: z.array(z.string()).max(100),
    images: z.array(z.string()).max(30),
  });
}
export function propose({ category, name, equipment, force }) {
  if (/\b(assisted|assistance)\b/i.test(name)) return ["reps", "assistance"];
  if (/weighted.*(pull.?up|chin.?up|dip|push.?up)/i.test(name))
    return ["reps", "added_weight"];
  if (category === "cardio" || /^running\b/i.test(name))
    return ["distance", "duration"];
  if (
    force === "static" ||
    category === "stretching" ||
    /\b(plank|planche|hold)\b/i.test(name)
  )
    return ["hold"];
  if (equipment === "bands") return ["reps", "band"];
  if (category === "plyometrics" || equipment === "body only" || !equipment)
    return ["reps"];
  return ["reps", "weight"];
}

export async function inspectImage(root, id, path) {
  if (!/^[\w-]+\/\d+\.jpg$/.test(path) || path.split("/")[0] !== id)
    throw Error("Invalid source path");
  let file = root;
  for (const part of ["exercises", ...path.split("/")]) {
    file = join(file, part);
    if ((await lstat(file)).isSymbolicLink()) throw Error("Invalid link");
  }
  const bytes = await readFile(file);
  if (bytes.length > 5242880) throw Error("Too large");
  const image = sharp(bytes, { limitInputPixels: 20000000, failOn: "warning" });
  if ((await image.metadata()).format !== "jpeg") throw Error("Not JPEG");
  await image.clone().raw().toBuffer();
  return {
    bytes,
    sha256: hash(bytes),
    thumb: await image
      .resize({ width: 192, withoutEnlargement: true })
      .webp()
      .toBuffer(),
  };
}
async function store(bucket, path, bytes, type) {
  const { error } = await bucket.upload(path, bytes, {
    contentType: type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (!error) return true;
  if (String(error.statusCode) !== "409" && error.error !== "Duplicate")
    throw error;
  const check = await bucket.download(path);
  if (
    check.error ||
    hash(Buffer.from(await check.data.arrayBuffer())) !== hash(bytes)
  )
    throw Error("Stored content mismatch");
  return false;
}
async function target(remote) {
  if (remote) {
    const url = z.string().url().parse(process.env.EXERCISE_SUPABASE_URL);
    if (
      !/^https:\/\/[a-z0-9]+\.supabase\.co$|^http:\/\/127\.0\.0\.1:54321$/.test(
        url,
      )
    )
      throw Error("Invalid Supabase endpoint");
    const client = createClient(url, process.env.EXERCISE_SERVICE_KEY, {
      auth: { persistSession: false },
    });
    const mappings = await client.rpc("exercise_seed_matches");
    if (mappings.error) throw mappings.error;
    const existing = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await client
        .from("exercises")
        .select(
          "id,owner_id,name_en,source_id,customized,verification,archived_at,source_commit,images",
        )
        .order("id")
        .range(offset, offset + 499);
      if (error) throw error;
      existing.push(
        ...data.map((row) => ({
          ...row,
          matched: mappings.data.find((m) => m.exercise_id === row.id)?.matched,
        })),
      );
      if (data.length < 500) break;
    }
    return {
      existing,
      async stage(items, report) {
        const { error } = await client.rpc("stage_exercise_import", {
          items,
          report,
        });
        if (error) throw error;
      },
      bucket: client.storage.from("exercise-images"),
      async save(batch) {
        const { error, data } = await client.rpc("import_exercise_batch", {
          batch,
        });
        if (error) throw error;
        return data;
      },
    };
  }
  const data = await readFile(snapshot).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  const db = data
    ? new PGlite({ loadDataDir: new Blob([data]) })
    : await migrate();
  return {
    existing: (
      await db.query(
        "select e.*,m.source_id as matched from public.exercises e left join private.exercise_seed_matches m on e.id=m.exercise_id",
      )
    ).rows,
    async save(batch) {
      return (
        await db.query("select public.import_exercise_batch($1) as n", [
          JSON.stringify(batch),
        ])
      ).rows[0].n;
    },
    async close(apply) {
      if (apply)
        await writeFile(
          snapshot,
          new Uint8Array(await (await db.dumpDataDir("gzip")).arrayBuffer()),
        );
      await db.close();
    },
  };
}

export async function run(root, db, apply, rights = {}, stage = false) {
  const schema = validator(await json(join(root, "schema.json")));
  const all = z
    .array(z.unknown())
    .parse(await json(join(root, "dist/exercises.json")));
  const report = {
    commit,
    apply,
    total: all.length,
    valid: 0,
    invalid: [],
    duplicates: [],
    matches: [],
    conflicts: [],
    create: 0,
    update: 0,
    unchanged: 0,
    written: 0,
    existing: db.existing.length,
    custom: db.existing.filter((e) => e.owner_id).length,
    measurementReview: 0,
    missingReferences: [],
    missingInstructions: [],
    discovered: 0,
    downloaded: 0,
    eligible: 0,
    uploaded: 0,
    skipped: 0,
    failed: [],
    unresolved: [],
    manifest: [],
  };
  const normalize = (s) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .replace(/s$/, "");
  const seen = new Set(),
    rows = [];
  for (const [index, raw] of all.entries()) {
    const result = schema.safeParse(raw);
    if (!result.success) {
      report.invalid.push({ index, error: result.error.issues });
      continue;
    }
    const x = result.data;
    if (seen.has(x.id)) {
      report.duplicates.push(x.id);
      continue;
    }
    seen.add(x.id);
    report.valid++;
    const old =
      db.existing.find((e) => e.source_id === x.id) ??
      db.existing.find((e) => e.matched === x.id);
    for (const e of db.existing.filter(
      (e) =>
        !e.source_id &&
        !e.owner_id &&
        normalize(e.name_en) === normalize(x.name),
    ))
      report.matches.push({ source: x.id, id: e.id });
    const locked =
      old &&
      (old.customized || old.archived_at || old.verification === "reviewed");
    if (locked) report.conflicts.push(x.id);
    if (!x.images.length) report.missingReferences.push(x.id);
    if (!x.instructions.length) report.missingInstructions.push(x.id);
    const images = [],
      image_manifest = [];
    for (const path of x.images) {
      report.discovered++;
      const item = { path, status: "unresolved" };
      image_manifest.push(item);
      report.manifest.push(item);
      try {
        const media = await inspectImage(root, x.id, path);
        report.downloaded++;
        item.sha256 = media.sha256;
        const approval = rights[path];
        if (
          !approval ||
          approval.sha256 !== media.sha256 ||
          !approval.license?.trim() ||
          !approval.evidence?.trim()
        ) {
          report.unresolved.push(path);
          report.skipped++;
          continue;
        }
        report.eligible++;
        Object.assign(item, {
          license: approval.license,
          evidenceHash: hash(approval.evidence),
          status: "cleared",
        });
        if (locked || (!apply && !stage)) {
          report.skipped++;
          continue;
        }
        if (!db.bucket)
          throw Error("Supabase Storage required for cleared images");
        const key = x.id + "/" + media.sha256 + ".jpg";
        await retry(() =>
          store(
            db.bucket,
            key.replace(".jpg", ".thumb.webp"),
            media.thumb,
            "image/webp",
          ),
        );
        if (await retry(() => store(db.bucket, key, media.bytes, "image/jpeg")))
          report.uploaded++;
        else report.skipped++;
        images.push(key);
        item.key = key;
        item.status = "hosted";
      } catch (e) {
        item.status = "failed";
        report.failed.push({ path, error: e.message });
      }
    }
    if (locked) continue;
    if (
      old?.images.length &&
      image_manifest.some((i) => i.status === "failed")
    ) {
      report.conflicts.push(x.id);
      continue;
    }
    if (!old) report.create++;
    else if (
      old.source_commit !== commit ||
      JSON.stringify(images) !== JSON.stringify(old.images) ||
      (!apply && image_manifest.some((i) => i.status === "cleared"))
    )
      report.update++;
    else report.unchanged++;
    report.measurementReview++;
    rows.push({
      source_id: x.id,
      source_commit: commit,
      name_en: x.name,
      category: x.category,
      level: x.level,
      force: x.force,
      mechanic: x.mechanic,
      equipment: x.equipment ? [x.equipment] : [],
      primary_muscles: x.primaryMuscles,
      secondary_muscles: x.secondaryMuscles,
      instructions: x.instructions,
      images,
      image_manifest,
      fields: propose(x),
      verification: "needs_review",
    });
  }
  if (stage) {
    if (
      report.invalid.length ||
      report.duplicates.length ||
      report.failed.length
    )
      throw Error("Resolve validation errors before staging");
    await db.stage(rows, {
      commit,
      total: report.total,
      matches: report.matches,
      unresolved: report.unresolved.length,
      missing: report.missingReferences.length,
      conflicts: report.conflicts.length,
    });
  }
  if (apply)
    for (let i = 0; i < rows.length; i += 50)
      report.written += await db.save(rows.slice(i, i + 50));
  return report;
}
if (import.meta.main) {
  const apply = process.argv.includes("--apply"),
    stage = process.argv.includes("--stage");
  if (stage && (apply || !process.argv.includes("--supabase")))
    throw Error("Use --stage with --supabase only");
  await mkdir(folder, { recursive: true });
  const root = await checkout();
  const db = await target(process.argv.includes("--supabase"));
  const report = await run(
    root,
    db,
    apply,
    await json("scripts/exercise-rights.json"),
    stage,
  );
  await db.close?.(apply);
  await writeFile(
    join(
      folder,
      stage ? "staged.json" : apply ? "import.json" : "dry-run.json",
    ),
    JSON.stringify(report, null, 2),
  );
  console.log(
    Object.fromEntries(
      Object.entries(report).map(([k, v]) => [
        k,
        Array.isArray(v) ? v.length : v,
      ]),
    ),
  );
  if (report.failed.length || report.invalid.length || report.duplicates.length)
    process.exitCode = 1;
}
