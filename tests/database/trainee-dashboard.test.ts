import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actor, migrate } from "./fixture";

const trainee = "df000000-0000-4000-8000-000000000001";
const trainer = "df000000-0000-4000-8000-000000000002";
const otherTrainer = "df000000-0000-4000-8000-000000000003";
const pendingTrainer = "df000000-0000-4000-8000-000000000004";
const relation = "df000000-0000-4000-8000-000000000005";
const otherRelation = "df000000-0000-4000-8000-000000000006";
const pendingRelation = "df000000-0000-4000-8000-000000000007";
let db: PGlite;

beforeAll(async () => {
  db = await migrate();
  for (const [id, name] of [
    [trainee, "trainee"],
    [trainer, "trainer"],
    [otherTrainer, "other_trainer"],
    [pendingTrainer, "pending_trainer"],
  ]) {
    await db.exec("reset role");
    await db.query(
      "insert into auth.users (id, email_confirmed_at) values ($1, now())",
      [id],
    );
    await actor(db, id);
    await db.query(
      "select public.complete_onboarding($1, 'FitFood Test', 'bolt', 'en', 'UTC', 'metric', true)",
      [name],
    );
  }
  await db.exec("reset role");
  await db.query(
    "insert into private.user_roles (user_id, role) values ($1, 'trainer'), ($2, 'trainer'), ($3, 'trainer'), ($2, 'admin')",
    [trainer, otherTrainer, pendingTrainer],
  );
  await db.query(
    "insert into public.trainer_relationships (id, trainee_id, trainer_id, status) values ($1, $2, $3, 'accepted'), ($4, $2, $5, 'accepted'), ($6, $2, $7, 'pending')",
    [
      relation,
      trainee,
      trainer,
      otherRelation,
      otherTrainer,
      pendingRelation,
      pendingTrainer,
    ],
  );
});

afterAll(async () => {
  await db?.close();
});

const cards = "select * from public.trainee_cards($1,$2)";
const manage = "select public.manage_assignment($1,$2,$3) id";
const prefs = "select public.dashboard_preferences($1,$2)";
const config = {
  period: "30",
  slots: [
    { key: "workouts", calc: "total" },
    { key: "nutritionRate", calc: "percent" },
    { key: "bodyweight", calc: "latest" },
  ],
};
it("separates trainers, pending relationships, previews and saved preferences", async () => {
  await actor(db, trainer);
  await expect(
    db.query(prefs, [
      relation,
      { period: "custom", from: "bad", slots: config.slots },
    ]),
  ).rejects.toMatchObject({ code: "22023" });
  const before = await db.query(cards, [[relation, otherRelation], null]);
  expect(before.rows).toMatchObject([
    { relationship: relation, metrics: [null, null, null] },
  ]);
  await db.query(prefs, [relation, { ...config, period: "14" }]);
  await db.query("select public.dashboard_presets($1)", [
    { items: [{ id: "sample", name: "Sample", config }], preferred: "sample" },
  ]);
  await actor(db, otherTrainer);
  expect(
    (await db.query(cards, [[relation, otherRelation], null])).rows,
  ).toMatchObject([{ relationship: otherRelation, config: { period: "30" } }]);
  expect(
    (await db.query("select public.dashboard_presets() as settings")).rows,
  ).toEqual([{ settings: null }]);
  await expect(db.query(prefs, [relation, config])).rejects.toMatchObject({
    code: "42501",
  });
  await actor(db, pendingTrainer);
  expect((await db.query(cards, [[pendingRelation], config])).rows).toEqual([]);
  await expect(
    db.query(manage, [pendingRelation, "habit", { name: "Sleep" }]),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, trainee);
  expect((await db.query(cards, [[relation], null])).rows).toEqual([]);
  await db.query(
    "insert into public.body_measurements(measured_on,metric,quantity) values(current_date-2,'bodyweight',76),(current_date,'bodyweight',72)",
  );
  await actor(db, trainer);
  expect((await db.query(cards, [[relation], null])).rows).toMatchObject([
    { config: { period: "14" }, metrics: [null, null, 72] },
  ]);
  const preview = {
    ...config,
    slots: ["change", "average", "latest"].map((calc) => ({
      key: "bodyweight",
      calc,
    })),
  };
  expect((await db.query(cards, [[relation], preview])).rows).toMatchObject([
    { metrics: [-4, 74, 72] },
  ]);
  expect(
    (
      await db.query(cards, [
        [relation],
        { ...preview, period: "custom", from: "2001-01-01", to: "2001-01-02" },
      ])
    ).rows,
  ).toMatchObject([{ metrics: [null, null, null] }]);
});
it("limits edits to the assigning coach and preserves habit completions", async () => {
  await actor(db, trainer);
  const save = async (kind: string, data: object) =>
    (await db.query<{ id: string }>(manage, [relation, kind, data])).rows[0]!
      .id;
  const goal = await save("goal", {
    name: "Reps",
    kind: "manual",
    target: 10,
    current: 4,
  });
  const habit = await save("habit", { name: "Walk", request: pendingRelation });
  expect(await save("habit", { name: "Walk", request: pendingRelation })).toBe(
    habit,
  );
  await expect(
    save("habit", { name: "Run", request: pendingRelation }),
  ).rejects.toMatchObject({ code: "22023" });
  await save("habit", { id: habit, name: "Stretch" });
  await actor(db, otherTrainer);
  await expect(
    db.query(manage, [otherRelation, "habit", { id: habit, name: "Changed" }]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.query(manage, [
      otherRelation,
      "goal",
      { id: goal, name: "Changed", target: 10, current: 9 },
    ]),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, trainee);
  await db.query(
    "insert into public.habit_completions(habit_id,completed_on) values($1,current_date)",
    [habit],
  );
  await actor(db, trainer);
  expect(
    (
      await db.query(cards, [
        [relation],
        {
          period: "all",
          primary: goal,
          slots: [
            { key: "goal", ref: goal },
            { key: "habit", ref: habit },
            { key: "streak", ref: habit },
          ],
        },
      ])
    ).rows,
  ).toMatchObject([
    { metrics: [40, 100, 1], goal: { name: "Reps", current: 4, target: 10 } },
  ]);
  await save("release", { id: habit });
  await actor(db, trainee);
  expect(
    (await db.query("select * from public.habit_completions")).rows,
  ).toHaveLength(1);
  await actor(db, trainer);
  await db.query("select public.change_coaching($1,'disconnected')", [
    relation,
  ]);
  expect((await db.query(cards, [[relation], null])).rows).toEqual([]);
  await expect(
    db.query("select public.dashboard_items($1)", [relation]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(save("habit", { name: "No" })).rejects.toMatchObject({
    code: "42501",
  });
});
it("aggregates completed sets, nutrition, target ratios and exercise personal records", async () => {
  await db.exec("reset role");
  const ex = "df000000-0000-4000-8000-000000000009";
  await db.query(
    "insert into public.exercises(id,owner_id,name_en,category,fields) values($1,$2,'Test lift','strength',array['reps','weight'])",
    [ex, trainee],
  );
  await db.query(
    "insert into public.workouts(owner_id,title,workout_day,status,actual,started_at,finished_at) values($1,'Session',current_date,'completed',$2,now()-interval '30 minutes',now())",
    [
      trainee,
      JSON.stringify([
        {
          exercise_id: ex,
          sets: [
            { status: "completed", actual: { reps: 5, weight: 30 } },
            { status: "completed", actual: { reps: 2, weight: 50 } },
            { status: "skipped", actual: { weight: 99, reps: 9 } },
          ],
        },
      ]),
    ],
  );
  await db.query(
    "insert into public.nutrition_targets(owner_id,effective_on,targets) values($1,current_date,$2)",
    [trainee, { kcal: 2000 }],
  );
  await db.query(
    "insert into public.diary_entries(owner_id,logged_on,logged_time,timezone,title,status,quantity,origin,unit,values_per_unit) values($1,current_date,'12:00','UTC','Meal','consumed',2,'custom','portions',$2)",
    [
      trainee,
      {
        kcal: 800,
        protein: 24,
        carbs: 0,
        fat: 1,
        saturated: null,
        unsaturated: null,
      },
    ],
  );
  await actor(db, otherTrainer);
  const read = async (slots: object[]) =>
    (
      await db.query<{ metrics: number[] }>(cards, [
        [otherRelation],
        { period: "7", slots },
      ])
    ).rows[0]!.metrics;
  expect(
    await read([
      { key: "volume" },
      { key: "minutes", calc: "total" },
      { key: "frequency" },
    ]),
  ).toEqual([250, 30, 1]);
  expect(
    await read([
      { key: "exercise", field: "reps", ref: ex, calc: "total" },
      { key: "exercise", field: "weight", ref: ex, calc: "best" },
      { key: "exercise", field: "hold", ref: ex, calc: "total" },
    ]),
  ).toEqual([7, 50, null]);
  expect(
    await read([
      { key: "nutritionRate" },
      { key: "protein", calc: "average" },
      { key: "saturated", calc: "total" },
    ]),
  ).toEqual([80, 48, null]);
});
it("copies the default at acceptance and protects assigned programs and notes", async () => {
  await actor(db, pendingTrainer);
  await db.query("select public.dashboard_presets($1)", [
    {
      preferred: "test",
      items: [
        { id: "test", name: "Test", config: { ...config, period: "90" } },
      ],
    },
  ]);
  await db.query("select public.change_coaching($1,'accepted')", [
    pendingRelation,
  ]);
  await db.query("select public.dashboard_presets($1)", [
    { preferred: "general", items: [] },
  ]);
  expect((await db.query(cards, [[pendingRelation], null])).rows).toMatchObject(
    [{ config: { period: "90" } }],
  );
  await db.query(
    "insert into public.private_coaching_notes(relationship_id,body) values($1,'Initial')",
    [pendingRelation],
  );
  await db.query(
    "update public.private_coaching_notes set body='Edited' where relationship_id=$1",
    [pendingRelation],
  );
  expect(
    (
      await db.query(
        "select id from public.private_coaching_notes where edited_at is not null",
      )
    ).rows,
  ).toHaveLength(1);
  await db.exec("reset role");
  const ex = "df000000-0000-4000-8000-000000000022";
  await db.query(
    "insert into public.exercises(id,owner_id,name_en,category,fields) values($1,$2,'Squat test','strength',array['reps'])",
    [ex, trainee],
  );
  const templates = [
    {
      id: pendingRelation,
      name: "Test session",
      exercises: [{ id: ex, exercise_id: ex, sets: [{ reps: 12 }] }],
    },
  ];
  const id = (
    await db.query<{ id: string }>(
      "insert into public.training_programs(owner_id,assigned_by,name,templates) values($1,$2,'Test program',$3) returning id",
      [trainee, pendingTrainer, JSON.stringify(templates)],
    )
  ).rows[0]!.id;
  await actor(db, otherTrainer);
  expect(
    (await db.query("select id from public.private_coaching_notes")).rows,
  ).toEqual([]);
  await expect(
    db.query(manage, [otherRelation, "removeProgram", { id }]),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, pendingTrainer);
  await db.query(manage, [
    pendingRelation,
    "program",
    { id, name: "Renamed", templates },
  ]);
  await db.query(manage, [pendingRelation, "removeProgram", { id }]);
  expect(
    (
      await db.query(
        "select name from public.training_programs where archived_at is not null",
      )
    ).rows,
  ).toEqual([{ name: "Renamed" }]);
  await db.exec("reset role");
  await db.query(
    "update private.account_controls set status='suspended' where user_id=$1",
    [pendingTrainer],
  );
  await actor(db, pendingTrainer);
  expect((await db.query(cards, [[pendingRelation], null])).rows).toEqual([]);
  await expect(
    db.query(prefs, [pendingRelation, config]),
  ).rejects.toMatchObject({ code: "42501" });
});
