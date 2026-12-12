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

it("retires the 16 unmapped seeds and keeps the seven import targets", async () => {
  expect(
    (
      await db.query(
        "select count(*)::int as archived from exercises where archived_at is not null",
      )
    ).rows,
  ).toEqual([{ archived: 16 }]);
  expect(
    (
      await db.query(
        "select count(*)::int as active from exercises where owner_id is null and archived_at is null",
      )
    ).rows,
  ).toEqual([{ active: 7 }]);
});
afterAll(async () => {
  await db?.close();
});

it("keeps personal exercises readable but denies members all definition writes", async () => {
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
  await expect(db.query(save, [global!.id, exercise])).rejects.toMatchObject({
    code: "42501",
  });
  await expect(
    db.query(save, [null, { ...exercise, global: true }]),
  ).rejects.toMatchObject({ code: "42501" });
  for (const [id, payload] of [
    [null, exercise],
    [legacyExercise, exercise],
    [legacyExercise, { archive: true }],
    [legacyExercise, { restore_text: true }],
    [global!.id, { restore_text: true }],
  ]) {
    await expect(db.query(save, [id, payload])).rejects.toMatchObject({
      code: "42501",
    });
  }
  await expect(
    db.query("select private.save_exercise(null,$1)", [exercise]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.query("select * from private.exercise_original_text"),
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
    await db.query(save, [
      exerciseId,
      {
        ...renamed,
        notes: "Changed",
        instructions: ["Changed"],
        rest_seconds: 42,
        fields: ["hold"],
      },
    ]);
    await db.query(save, [
      exerciseId,
      { restore_text: true, fields: ["reps"] },
    ]);
    expect(
      (
        await db.query(
          "select name_en,notes,instructions,rest_seconds,fields from exercises where id=$1",
          [exerciseId],
        )
      ).rows,
    ).toEqual([
      {
        name_en: exercise.name_en,
        notes: null,
        instructions: [],
        rest_seconds: 42,
        fields: ["hold"],
      },
    ]);
    await db.query(save, [exerciseId, { ...renamed, archive: true }]);
    expect((await db.query(readExercise, [exerciseId])).rows).toEqual([
      { ...updated, name_en: exercise.name_en, archived: true },
    ]);
  }
  await expect(
    db.query(save, [legacyExercise, { restore_text: true }]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.query(save, [legacyExercise, exercise]),
  ).rejects.toMatchObject({ code: "42501" });
});

it("denies exercise changes when suspended and global writes after role loss", async () => {
  await db.exec("reset role");
  await db.query(
    "update private.account_controls set status = 'suspended' where user_id = $1",
    [trainer],
  );
  await actor(db, trainer);
  await expect(
    db.query(save, [null, { ...exercise, global: true }]),
  ).rejects.toMatchObject({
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
  await expect(
    db.query(save, [null, { ...exercise, global: true }]),
  ).rejects.toMatchObject({
    code: "42501",
  });
});

it("only allows admins to preview and approve a staged import once", async () => {
  const stage = "select stage_exercise_import($1,$2) as id";
  const review = "select review_exercise_import($1) as report";
  const batch = JSON.stringify([
    {
      ...exercise,
      source_id: "Example",
      source_commit: "b".repeat(40),
      level: "beginner",
      primary_muscles: [],
      secondary_muscles: [],
      equipment: [],
      images: [],
      image_manifest: [],
      instructions: [],
      verification: "needs_review",
    },
  ]);
  await db.exec("reset role");
  const {
    rows: [job],
  } = await db.query<{ id: string }>(stage, [batch, "{}"]);
  await actor(db, trainee);
  await expect(db.query(review, [null])).rejects.toMatchObject({
    code: "42501",
  });
  await expect(db.query(review, [job!.id])).rejects.toMatchObject({
    code: "42501",
  });
  await actor(db, admin);
  await expect(db.query(stage, [batch, "{}"])).rejects.toMatchObject({
    code: "42501",
  });
  expect((await db.query(review, [null])).rows[0]).toMatchObject({
    report: { create: 1, written: null },
  });
  await expect(db.query(review, [legacyExercise])).rejects.toThrow(
    "Recheck import",
  );
  for (let i = 0; i < 2; i++)
    expect((await db.query(review, [job!.id])).rows[0]).toMatchObject({
      report: { create: 0, written: 1 },
    });
});

it("restricts imports, rejects arbitrary media, and keeps replacements and favorites stable", async () => {
  await actor(db, trainee);
  const sql = "select public.import_exercise_batch($1) as n";
  await expect(db.query(sql, ["[]"])).rejects.toMatchObject({ code: "42501" });
  await actor(db, admin);
  await expect(
    db.query(save, [null, { ...exercise, images: ["../bad.jpg"] }]),
  ).rejects.toThrow("Invalid image");
  await actor(db, trainee);
  const original = (
    await db.query<{ id: string }>(
      "select id from exercises where name_en='Pull-up'",
    )
  ).rows[0]!.id;
  await db.query("insert into exercise_favorites(exercise_id) values ($1)", [
    original,
  ]);
  await actor(db, admin);
  expect((await db.query("select * from exercise_favorites")).rows).toEqual([]);
  await expect(
    db.query(
      "insert into exercise_favorites(user_id,exercise_id) values ($1,$2)",
      [trainee, original],
    ),
  ).rejects.toMatchObject({ code: "42501" });
  await db.exec("reset role");
  const batch = JSON.stringify([
    {
      ...exercise,
      source_id: "Pullups",
      source_commit: "a".repeat(40),
      name_en: "Pullups",
      level: "beginner",
      primary_muscles: ["lats"],
      secondary_muscles: [],
      equipment: [],
      images: [],
      image_manifest: [],
      instructions: ["First", "Next"],
      verification: "needs_review",
    },
  ]);
  expect((await db.query(sql, [batch])).rows).toEqual([{ n: 1 }]);
  expect((await db.query(sql, [batch])).rows).toEqual([{ n: 0 }]);
  await actor(db, trainee);
  expect(
    (
      await db.query(
        "select e.id,name_en,instructions from exercises e join exercise_favorites f on e.id=f.exercise_id",
      )
    ).rows,
  ).toEqual([
    { id: original, name_en: "Pullups", instructions: ["First", "Next"] },
  ]);
  await db.query("delete from exercise_favorites where exercise_id=$1", [
    original,
  ]);
  await actor(db, admin);
  await db.query(save, [original, { ...exercise, review: true }]);
  await db.exec("reset role");
  expect((await db.query(sql, [batch])).rows).toEqual([{ n: 0 }]);
  expect(
    (
      await db.query("select name_en,verification from exercises where id=$1", [
        original,
      ])
    ).rows,
  ).toEqual([{ name_en: exercise.name_en, verification: "reviewed" }]);
  await actor(db, admin);
  await db.query(save, [original, { restore_text: true }]);
  expect(
    (
      await db.query("select name_en,instructions from exercises where id=$1", [
        original,
      ])
    ).rows,
  ).toEqual([{ name_en: "Pullups", instructions: ["First", "Next"] }]);
});
it("limits private images to authorized readers and prevents direct uploads", async () => {
  await db.exec("reset role");
  expect(
    (
      await db.query(
        "select public from storage.buckets where id='exercise-images'",
      )
    ).rows,
  ).toEqual([{ public: false }]);
  const path = "user/" + admin + "/" + legacyExercise + ".jpg";
  await db.query("insert into storage.objects values ('exercise-images',$1)", [
    path,
  ]);
  await actor(db, admin);
  await db.query(save, [null, { ...exercise, images: [path] }]);
  expect((await db.query("select name from storage.objects")).rows).toEqual([
    { name: path },
  ]);
  await expect(
    db.query("insert into storage.objects values ('exercise-images','bad')"),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, trainee);
  expect((await db.query("select name from storage.objects")).rows).toEqual([]);
  await expect(
    db.query(save, [null, { ...exercise, images: [path] }]),
  ).rejects.toMatchObject({ code: "42501" });
});
it("preserves program measurement overrides and blocks archive while in use", async () => {
  await db.exec("reset role");
  await db.query(
    "insert into private.user_roles(user_id,role) values ($1,'trainer')",
    [trainee],
  );
  await actor(db, trainee);
  const plan = [
    {
      id: trainee,
      name: "Test session",
      exercises: [
        {
          id: legacyExercise,
          exercise_id: legacyExercise,
          fields: ["hold"],
          sets: [{ hold: 20 }],
        },
      ],
    },
  ];
  const program = (
    await db.query<{ id: string }>(
      "select save_program(null,'Test plan','',$1) as id",
      [JSON.stringify(plan)],
    )
  ).rows[0]!.id;
  await expect(
    db.query(save, [legacyExercise, { archive: true }]),
  ).rejects.toMatchObject({ code: "23503" });
  await db.exec("reset role");
  await db.query(
    "insert into profiles(user_id,username,display_name) values ($1,'example','Example')",
    [trainee],
  );
  await actor(db, trainee);
  const workout = (
    await db.query<{ id: string }>("select start_workout('Test',$1,$2) as id", [
      program,
      trainee,
    ])
  ).rows[0]!.id;
  expect(
    (
      await db.query(
        "select prescription->0->'fields' as fields from workouts where id=$1",
        [workout],
      )
    ).rows,
  ).toEqual([{ fields: ["hold"] }]);
});

it("preserves modified seeds and ambiguous same-name legacy globals", async () => {
  const copy = await migrate(async (database, file) => {
    if (file !== "20261212090000_exercise_library.sql") return;
    await database.exec(`
 update exercises set rest_seconds=42 where name_en='Running';
 insert into exercises(owner_id,name_en,name_nl,category,muscle_groups,equipment,fields)
 select null,name_en,name_nl,category,muscle_groups,equipment,fields from exercises where name_en='Cycling';
 `);
  });
  try {
    expect(
      (
        await copy.query(
          "select name_en from exercises where name_en in ('Cycling','Running') and archived_at is null order by name_en",
        )
      ).rows,
    ).toEqual([
      { name_en: "Cycling" },
      { name_en: "Cycling" },
      { name_en: "Running" },
    ]);
  } finally {
    await copy.close();
  }
});
