import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actor, migrate } from "./fixture";

const trainee = "31000000-0000-4000-8000-000000000001";
const trainer = "31000000-0000-4000-8000-000000000002";
const admin = "31000000-0000-4000-8000-000000000003";
const legacyExercise = "31000000-0000-4000-8000-000000000004";
const save = "select public.save_exercise($1, $2) as id";
const exercise = {
  name_en: "Test exercise",
  category: "strength",
  fields: ["reps"],
  rest_seconds: 90,
};
let db: PGlite;

beforeAll(async () => {
  db = await migrate();
  await db.query("insert into auth.users (id) values ($1), ($2), ($3)", [
    trainee,
    trainer,
    admin,
  ]);
  await db.query(
    "insert into private.account_controls (user_id, adult_attested_at) values ($1, now()), ($2, now()), ($3, now())",
    [trainee, trainer, admin],
  );
  await db.query(
    "insert into private.user_roles (user_id, role) values ($1, 'trainer'), ($2, 'admin')",
    [trainer, admin],
  );
  await db.query(
    "insert into public.exercises (id, owner_id, name_en, category, fields) values ($1, $2, 'Legacy exercise', 'strength', array['reps'])",
    [legacyExercise, trainee],
  );
});

afterAll(async () => {
  await db?.close();
});

it("keeps existing personal exercises readable but denies trainee writes", async () => {
  await actor(db, trainee);
  const readExercise =
    "select name_en, archived_at from public.exercises where id = $1";
  const existing = [{ name_en: "Legacy exercise", archived_at: null }];
  expect((await db.query(readExercise, [legacyExercise])).rows).toEqual(
    existing,
  );
  const {
    rows: [global],
  } = await db.query<{ id: string }>(
    "select id from public.exercises where name_en = 'Pull-up'",
  );
  for (const id of [null, legacyExercise, global!.id]) {
    await expect(db.query(save, [id, exercise])).rejects.toMatchObject({
      code: "42501",
    });
  }
  await expect(
    db.query(save, [null, { ...exercise, global: true }]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.query(save, [legacyExercise, { ...exercise, archive: true }]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.query("delete from public.exercises where id = $1", [legacyExercise]),
  ).rejects.toMatchObject({ code: "42501" });
  expect((await db.query(readExercise, [legacyExercise])).rows).toEqual(
    existing,
  );
});

it.each([
  ["trainer", trainer],
  ["admin", admin],
])("allows an active %s to manage global and own exercises", async (_, id) => {
  await actor(db, id);
  for (const global of [false, true]) {
    const {
      rows: [saved],
    } = await db.query<{ id: string }>(save, [null, { ...exercise, global }]);
    const exerciseId = saved!.id;
    const renamed = { ...exercise, name_en: "Updated exercise" };
    await db.query(save, [exerciseId, renamed]);
    const readExercise =
      "select name_en, owner_id, archived_at is not null as archived from public.exercises where id = $1";
    const updated = { name_en: renamed.name_en, owner_id: global ? null : id };
    expect((await db.query(readExercise, [exerciseId])).rows).toEqual([
      { ...updated, archived: false },
    ]);
    await db.query(save, [exerciseId, { ...renamed, archive: true }]);
    expect((await db.query(readExercise, [exerciseId])).rows).toEqual([
      { ...updated, archived: true },
    ]);
  }
  await expect(
    db.query(save, [legacyExercise, exercise]),
  ).rejects.toMatchObject({ code: "42501" });
});

it("denies exercise changes when a trainer is suspended or loses the role", async () => {
  await db.exec("reset role");
  await db.query(
    "update private.account_controls set status = 'suspended' where user_id = $1",
    [trainer],
  );
  await actor(db, trainer);
  await expect(db.query(save, [null, exercise])).rejects.toMatchObject({
    code: "42501",
  });

  await db.exec("reset role");
  await db.query(
    "update private.account_controls set status = 'active' where user_id = $1",
    [trainer],
  );
  await db.query("delete from private.user_roles where user_id = $1", [
    trainer,
  ]);
  await actor(db, trainer);
  await expect(db.query(save, [null, exercise])).rejects.toMatchObject({
    code: "42501",
  });
});
