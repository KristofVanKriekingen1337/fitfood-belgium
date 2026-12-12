import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { run, propose, inspectImage } from "./exercise-import.mjs";

test("proposes tracking fields independently of catalog names", () => {
  assert.deepEqual(propose({ name: "Weighted Pull Ups" }), [
    "reps",
    "added_weight",
  ]);
  assert.deepEqual(propose({ name: "Assisted pull-up" }), [
    "reps",
    "assistance",
  ]);
  assert.deepEqual(propose({ name: "Plank" }), ["hold"]);
  assert.deepEqual(propose({ name: "Bench Press", equipment: "barbell" }), [
    "reps",
    "weight",
  ]);
});
test("validates all items, checks rights by hash, preserves order and skips stored objects", async () => {
  const root = await mkdtemp(join(tmpdir(), "fitfood-import-test-"));
  await mkdir(join(root, "dist"));
  await mkdir(join(root, "exercises", "Example"), { recursive: true });
  const item = {
    id: "Example",
    name: "Example",
    primaryMuscles: ["chest"],
    secondaryMuscles: [],
    category: "strength",
    level: "beginner",
    equipment: null,
    mechanic: null,
    force: null,
    images: ["Example/1.jpg", "Example/0.jpg", "Example/2.jpg"],
    instructions: [],
  };
  const properties = {
    id: { pattern: "^[a-zA-Z]+$" },
    primaryMuscles: { items: [{ enum: ["chest"] }] },
    category: { enum: ["strength"] },
    equipment: { enum: [null, "bands"] },
    level: { enum: ["beginner"] },
    force: { enum: [null, "push"] },
    mechanic: { enum: [null, "compound"] },
  };
  await writeFile(join(root, "schema.json"), JSON.stringify({ properties }));
  await writeFile(
    join(root, "dist", "exercises.json"),
    JSON.stringify([
      item,
      item,
      { ...item, primaryMuscles: ["chest", "invalid"] },
    ]),
  );
  const rights = {};
  for (const [index, path] of item.images.entries()) {
    const bytes = await sharp({
      create: {
        width: 2,
        height: 2,
        channels: 3,
        background: { r: index * 60, g: 0, b: 0 },
      },
    })
      .jpeg()
      .toBuffer();
    await writeFile(join(root, "exercises", path), bytes);
    if (index < 2)
      rights[path] = {
        sha256: createHash("sha256").update(bytes).digest("hex"),
        license: "fixture",
        evidence: "solid test color",
      };
  }
  const objects = new Map();
  const records = [];
  const db = {
    existing: [],
    bucket: {
      upload(path, data) {
        if (objects.has(path)) return { error: { statusCode: "409" } };
        objects.set(path, data);
        return {};
      },
      download(path) {
        return { data: new Blob([objects.get(path)]) };
      },
    },
    save(batch) {
      records.push(...batch);
      return batch.length;
    },
  };
  const dry = await run(root, db, false, rights);
  assert.equal(dry.invalid.length, 1);
  assert.equal(dry.duplicates.length, 1);
  assert.equal(dry.eligible, 2);
  assert.equal(records.length + objects.size, 0);
  const first = await run(root, db, true, rights);
  assert.equal(first.uploaded, 2);
  assert.deepEqual(
    records[0].images,
    Object.values(rights).map((r) => "Example/" + r.sha256 + ".jpg"),
  );
  assert.equal((await run(root, db, true, rights)).uploaded, 0);
  assert.equal(objects.size, 4);
  await assert.rejects(inspectImage(root, "Example", "../outside.jpg"));
  await writeFile(join(root, "exercises", "Example", "1.jpg"), "not an image");
  assert.equal((await run(root, db, false, rights)).failed.length, 1);
});
