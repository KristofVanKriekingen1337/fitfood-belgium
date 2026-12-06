import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actor, migrate } from "./fixture";

const member = "30000000-0000-4000-8000-000000000001";
const firstTrainer = "30000000-0000-4000-8000-000000000002";
const secondTrainer = "30000000-0000-4000-8000-000000000003";
const template = "30000000-0000-4000-8000-000000000004";
const exerciseKey = "30000000-0000-4000-8000-000000000005";
const secondMember = "30000000-0000-4000-8000-000000000006";
let db: PGlite;

beforeAll(async () => {
  db = await migrate();
  await db.query(
    "insert into auth.users values ($1, now()), ($2, now()), ($3, now()), ($4, now())",
    [member, firstTrainer, secondTrainer, secondMember],
  );
  for (const [id, name] of [
    [member, "member"],
    [firstTrainer, "trainer_a"],
    [secondTrainer, "trainer_b"],
    [secondMember, "other_member"],
  ]) {
    await actor(db, id);
    await db.query(
      "select public.complete_onboarding($1, 'FitFood Test', 'bolt', 'en', 'UTC', 'metric', true)",
      [name],
    );
  }
  await db.exec("reset role");
  await db.query(
    "insert into private.user_roles (user_id, role) values ($1, 'trainer'), ($2, 'trainer')",
    [firstTrainer, secondTrainer],
  );
});

afterAll(async () => {
  await db?.close();
});

it("keeps prescribed values through edits and keeps extra or incomplete results independent", async () => {
  await actor(db, member);
  const {
    rows: [exercise],
  } = await db.query<{ id: string }>(
    "select id from public.exercises where name_en = 'Pull-up'",
  );
  const plan = [
    {
      id: template,
      name: "Test session",
      exercises: [
        {
          id: exerciseKey,
          exercise_id: exercise!.id,
          sets: [{ reps: 12 }, { reps: 12 }],
          rest_seconds: 90,
        },
      ],
    },
  ];
  const programQuery =
    "select public.save_program($1, 'Test program', '', $2) as id";
  const {
    rows: [program],
  } = await db.query<{ id: string }>(programQuery, [
    null,
    JSON.stringify(plan),
  ]);
  const {
    rows: [workout],
  } = await db.query<{ id: string }>(
    "select public.start_workout('', $1, $2) as id",
    [program!.id, template],
  );
  const actual = [
    {
      id: exerciseKey,
      exercise_id: exercise!.id,
      sets: [
        { status: "completed", actual: { reps: 8 } },
        { status: "pending", actual: { reps: 12 } },
        { status: "completed", actual: { reps: 5 } },
      ],
    },
  ];
  const update =
    "select public.save_workout($1, $2, current_date, 'Test', '', $3, true)";
  await db.query(update, [workout!.id, 1, JSON.stringify(actual)]);
  await expect(
    db.query(update, [workout!.id, 1, JSON.stringify(actual)]),
  ).rejects.toMatchObject({ code: "40001" });
  plan[0]!.exercises[0]!.sets[0]!.reps = 15;
  await db.query(programQuery, [program!.id, JSON.stringify(plan)]);
  const totals = await db.query(
    "select prescription #> '{0,sets}' as planned, actual #> '{0,sets}' as actual from public.workouts where id = $1",
    [workout!.id],
  );
  expect(totals.rows).toEqual([
    { planned: [{ reps: 12 }, { reps: 12 }], actual: actual[0]!.sets },
  ]);
  const {
    rows: [day],
  } = await db.query<{
    actual: string;
    target: string;
    completed_sets: number;
  }>(
    "select actual, target, completed_sets from public.training_daily($1, current_date, current_date, $2, 'reps')",
    [member, exercise!.id],
  );
  expect(day).toEqual({ actual: "13", target: "24", completed_sets: 2 });
  const best =
    "select value, workout_id from public.personal_best($1, $2, 'reps')";
  expect((await db.query(best, [member, exercise!.id])).rows).toEqual([
    { value: "8", workout_id: workout!.id },
  ]);
  await db.query("delete from public.workouts where id = $1", [workout!.id]);
  expect((await db.query(best, [member, exercise!.id])).rows).toEqual([]);
});

it("keeps trainee diary writes owner-only and revokes a disconnected trainer's reads and notes", async () => {
  await actor(db, member);
  await db.query(
    "insert into public.water_entries (logged_on, millilitres) values (current_date, 500)",
  );
  const request = "select public.request_coaching($1) as id";
  const {
    rows: [one],
  } = await db.query<{ id: string }>(request, [firstTrainer]);
  const {
    rows: [two],
  } = await db.query<{ id: string }>(request, [secondTrainer]);
  const change = "select public.change_coaching($1, $2)";
  const read =
    "select millilitres from public.water_entries where owner_id = $1";
  const diary = {
    logged_on: "2020-01-03",
    logged_time: "10:30",
    status: "consumed",
    quantity: 1,
    origin: "custom",
    title: "Coaching entry",
    values_per_unit: {
      kcal: 0,
      protein: null,
      carbs: null,
      fat: null,
      saturated: null,
      unsaturated: null,
    },
  };
  const save = "select public.save_diary_entry($1, $2, false, $3) as id";
  const remove = "select public.remove_diary_entry($1, $2)";
  const readDiary =
    "select owner_id, notes from public.diary_entries where id = $1";
  const { rows: saved } = await db.query<{ id: string }>(save, [
    null,
    diary,
    member,
  ]);
  const entry = saved[0]!.id;
  await expect(db.query(change, [one!.id, "accepted"])).rejects.toMatchObject({
    code: "42501",
  });
  await actor(db, firstTrainer);
  expect((await db.query(read, [member])).rows).toEqual([]);
  await expect(db.query(save, [null, diary, member])).rejects.toMatchObject({
    code: "42501",
  });
  await db.query(change, [one!.id, "accepted"]);
  expect((await db.query(readDiary, [entry])).rows).toEqual([
    { owner_id: member, notes: null },
  ]);
  await expect(db.query(save, [null, diary, member])).rejects.toMatchObject({
    code: "42501",
  });
  const edited = { ...diary, notes: "Updated note" };
  for (const subject of [member, null]) {
    await expect(
      db.query(save, [entry, edited, subject]),
    ).rejects.toMatchObject({
      code: "42501",
    });
    await expect(db.query(remove, [entry, subject])).rejects.toMatchObject({
      code: "42501",
    });
  }
  expect(
    (
      await db.query(
        "delete from public.diary_entries where id = $1 returning id",
        [entry],
      )
    ).rows,
  ).toEqual([]);
  expect((await db.query(readDiary, [entry])).rows).toEqual([
    { owner_id: member, notes: null },
  ]);
  expect((await db.query(read, [member])).rows).toEqual([{ millilitres: 500 }]);
  await db.query(
    "insert into public.private_coaching_notes (relationship_id, body) values ($1, 'Private note')",
    [one!.id],
  );
  await actor(db, secondTrainer);
  await db.query(change, [two!.id, "accepted"]);
  expect((await db.query(read, [member])).rows).toEqual([{ millilitres: 500 }]);
  expect(
    (await db.query("select * from public.private_coaching_notes")).rows,
  ).toEqual([]);
  await actor(db, member);
  expect(
    (await db.query("select * from public.private_coaching_notes")).rows,
  ).toEqual([]);
  await db.query(change, [one!.id, "disconnected"]);
  await actor(db, firstTrainer);
  expect((await db.query(read, [member])).rows).toEqual([]);
  expect((await db.query(readDiary, [entry])).rows).toEqual([]);
  expect(
    (await db.query("select * from public.private_coaching_notes")).rows,
  ).toEqual([]);
  await actor(db, secondTrainer);
  expect((await db.query(read, [member])).rows).toEqual([{ millilitres: 500 }]);
  expect((await db.query(readDiary, [entry])).rows).toHaveLength(1);
  await actor(db, member);
  await db.query(save, [entry, edited, null]);
  expect((await db.query(readDiary, [entry])).rows).toEqual([
    { owner_id: member, notes: edited.notes },
  ]);
  await db.query(remove, [entry, member]);
  expect((await db.query(readDiary, [entry])).rows).toEqual([]);
});

it("lets only the requester cancel a pending request and sends new requests under a new ID", async () => {
  const request = "select public.request_coaching($1) as id";
  const change = "select public.change_coaching($1, $2)";
  const notification =
    "select event, owner_id from public.notifications where related_id = $1";
  await actor(db, secondMember);
  const original = (await db.query<{ id: string }>(request, [firstTrainer]))
    .rows[0]!.id;

  await actor(db, firstTrainer);
  expect((await db.query(notification, [original])).rows).toEqual([
    { event: "requested", owner_id: firstTrainer },
  ]);
  await expect(db.query(change, [original, "cancelled"])).rejects.toMatchObject(
    {
      code: "42501",
    },
  );
  await actor(db, member);
  await expect(db.query(change, [original, "cancelled"])).rejects.toMatchObject(
    {
      code: "42501",
    },
  );

  await actor(db, secondMember);
  await db.query(change, [original, "cancelled"]);
  await db.query(change, [original, "cancelled"]);
  expect(
    (
      await db.query(
        "select status from public.coaching_connections() where id = $1",
        [original],
      )
    ).rows,
  ).toEqual([{ status: "cancelled" }]);
  expect((await db.query(notification, [original])).rows).toEqual([]);
  await actor(db, firstTrainer);
  expect((await db.query(notification, [original])).rows).toEqual([
    { event: "cancelled", owner_id: firstTrainer },
  ]);
  await expect(db.query(change, [original, "accepted"])).rejects.toMatchObject({
    code: "42501",
  });
  expect(
    (await db.query("select * from public.coaching_profile($1)", [original]))
      .rows,
  ).toEqual([]);

  await actor(db, secondMember);
  const replacement = (await db.query<{ id: string }>(request, [firstTrainer]))
    .rows[0]!.id;
  expect(replacement).not.toBe(original);
  await actor(db, firstTrainer);
  await db.query(change, [replacement, "accepted"]);
  await actor(db, secondMember);
  await expect(
    db.query(change, [replacement, "cancelled"]),
  ).rejects.toMatchObject({
    code: "42501",
  });
  await db.exec("reset role");
  expect(
    (
      await db.query(
        "select actor_id, previous_status, status from private.trainer_relationship_history where relationship_id = $1 and status = 'cancelled'",
        [original],
      )
    ).rows,
  ).toEqual([
    { actor_id: secondMember, previous_status: "pending", status: "cancelled" },
  ]);
  expect(
    (
      await db.query(
        "select actor_id, subject_id from private.audit_logs where resource_id = $1 and action = 'coaching_cancelled'",
        [original],
      )
    ).rows,
  ).toEqual([{ actor_id: secondMember, subject_id: secondMember }]);
});

it("shares trainee reports and accepts audited measurements only during an active relationship", async () => {
  const day = "2026-02-13";
  await actor(db, secondMember);
  const relation = (
    await db.query<{ id: string }>("select public.request_coaching($1) as id", [
      secondTrainer,
    ])
  ).rows[0]!.id;
  await db.query(
    "insert into public.body_measurements(measured_on, metric, quantity) values ($1, 'bodyweight', 80)",
    [day],
  );
  await db.query(
    "insert into public.water_entries(logged_on, millilitres) values ($1, 1200)",
    [day],
  );
  const exercise = (
    await db.query<{ id: string }>(
      "select id from public.exercises where name_en = 'Pull-up'",
    )
  ).rows[0]!.id;
  await db.exec("reset role");
  await db.query(
    "insert into public.workouts(owner_id, title, workout_day, status, actual) values ($1, 'Report workout', $2, 'completed', $3)",
    [
      secondMember,
      day,
      JSON.stringify([
        {
          exercise_id: exercise,
          sets: [{ status: "completed", actual: { reps: 10 } }],
        },
      ]),
    ],
  );

  const add = "select public.add_coaching_measurement($1, $2, $3, $4) as id";
  const weight = [relation, day, "bodyweight", 81.5];
  const body =
    "select quantity from public.body_measurements where owner_id = $1";
  const nutrition =
    "select actual from public.nutrition_daily($1, $2, $2, 'water')";
  const training =
    "select actual from public.training_daily($1, $2, $2, $3, 'reps')";
  const record = "select value from public.personal_best($1, $2, 'reps')";
  await actor(db, secondTrainer);
  await expect(db.query(add, weight)).rejects.toMatchObject({ code: "42501" });
  expect((await db.query(nutrition, [secondMember, day])).rows).toEqual([]);
  expect(
    (await db.query(training, [secondMember, day, exercise])).rows,
  ).toEqual([]);
  expect((await db.query(body, [secondMember])).rows).toEqual([]);
  await db.query("select public.change_coaching($1, 'accepted')", [relation]);

  await actor(db, member);
  await expect(db.query(add, weight)).rejects.toMatchObject({ code: "42501" });
  expect((await db.query(record, [secondMember, exercise])).rows).toEqual([]);
  await actor(db);
  await expect(db.query(add, weight)).rejects.toMatchObject({ code: "42501" });
  await actor(db, secondTrainer);
  expect((await db.query(nutrition, [secondMember, day])).rows).toEqual([
    { actual: "1200" },
  ]);
  expect(
    (await db.query(training, [secondMember, day, exercise])).rows,
  ).toEqual([{ actual: "10" }]);
  expect((await db.query(record, [secondMember, exercise])).rows).toEqual([
    { value: "10" },
  ]);
  await expect(
    db.query(add, [relation, day, "body_fat", 101]),
  ).rejects.toMatchObject({ code: "23514" });
  await expect(
    db.query(add, [relation, "2099-01-01", "bodyweight", 80]),
  ).rejects.toMatchObject({ code: "22023" });
  const saved = (await db.query<{ id: string }>(add, weight)).rows[0]!.id;
  expect(
    (await db.query(body + " order by quantity", [secondMember])).rows,
  ).toEqual([{ quantity: "80.000" }, { quantity: "81.500" }]);
  expect(
    (
      await db.query(
        "update public.body_measurements set quantity = 50 where id = $1 returning id",
        [saved],
      )
    ).rows,
  ).toEqual([]);

  await actor(db, secondMember);
  expect(
    (
      await db.query(
        "select owner_id, quantity from public.body_measurements where id = $1",
        [saved],
      )
    ).rows,
  ).toEqual([{ owner_id: secondMember, quantity: "81.500" }]);
  expect(
    (
      await db.query(
        "select action from public.my_account_activity() where action = 'trainer_measurement_added'",
      )
    ).rows,
  ).toEqual([{ action: "trainer_measurement_added" }]);
  await db.query("select public.change_coaching($1, 'disconnected')", [
    relation,
  ]);
  await actor(db, secondTrainer);
  await expect(db.query(add, weight)).rejects.toMatchObject({ code: "42501" });
  expect((await db.query(nutrition, [secondMember, day])).rows).toEqual([]);
  expect(
    (await db.query(training, [secondMember, day, exercise])).rows,
  ).toEqual([]);
  expect((await db.query(record, [secondMember, exercise])).rows).toEqual([]);
  expect((await db.query(body, [secondMember])).rows).toEqual([]);

  await db.exec("reset role");
  expect(
    (
      await db.query(
        "select actor_id, subject_id, action from private.audit_logs where resource_id = $1",
        [saved],
      )
    ).rows,
  ).toEqual([
    {
      actor_id: secondTrainer,
      subject_id: secondMember,
      action: "trainer_measurement_added",
    },
  ]);
});

it("computes consecutive local checklist dates and cascades deleted completions", async () => {
  await actor(db, member);
  const {
    rows: [habit],
  } = await db.query<{ id: string }>(
    "select public.save_habit(null, 'Checklist test', '') as id",
  );
  await db.query(
    "insert into public.habit_completions(habit_id, completed_on) values ($1, '2026-03-28'), ($1, '2026-03-29'), ($1, '2026-03-30')",
    [habit!.id],
  );
  expect(
    (await db.query("select * from public.habit_streaks('2026-03-31')")).rows,
  ).toEqual([{ habit_id: habit!.id, current_streak: 3, longest_streak: 3 }]);
  await db.query("delete from public.habits where id = $1", [habit!.id]);
  await db.exec("reset role");
  expect(
    (
      await db.query(
        "select * from public.habit_completions where habit_id = $1",
        [habit!.id],
      )
    ).rows,
  ).toEqual([]);
});

it("assigns private exercises and programs as independent trainee copies", async () => {
  const {
    rows: [first],
  } = await db.query<{ id: string }>(
    "select id from public.trainer_relationships where trainee_id = $1 and trainer_id = $2 and status = 'accepted'",
    [member, secondTrainer],
  );
  await actor(db, secondMember);
  const {
    rows: [second],
  } = await db.query<{ id: string }>(
    "select public.request_coaching($1) as id",
    [secondTrainer],
  );
  await actor(db, secondTrainer);
  await db.query("select public.change_coaching($1, 'accepted')", [second!.id]);
  const {
    rows: [exercise],
  } = await db.query<{ id: string }>(
    "select public.save_exercise(null, $1) as id",
    [
      JSON.stringify({
        name_en: "Private Test Exercise",
        category: "strength",
        fields: ["reps"],
        rest_seconds: 90,
      }),
    ],
  );
  const {
    rows: [program],
  } = await db.query<{ id: string }>(
    "select public.save_program(null, 'Coach plan', '', $1) as id",
    [
      JSON.stringify([
        {
          id: template,
          name: "Coaching session",
          exercises: [
            {
              id: exerciseKey,
              exercise_id: exercise!.id,
              sets: [{ reps: 12 }],
            },
          ],
        },
      ]),
    ],
  );
  const assignment = "select public.assign_program($1, $2) as id";
  const {
    rows: [assigned],
  } = await db.query<{ id: string }>(assignment, [first!.id, program!.id]);
  const {
    rows: [other],
  } = await db.query<{ id: string }>(assignment, [second!.id, program!.id]);
  await actor(db, member);
  const {
    rows: [copy],
  } = await db.query<{ templates: unknown }>(
    "select templates from public.training_programs where id = $1",
    [assigned!.id],
  );
  await db.query("select public.save_program($1, 'My version', '', $2)", [
    assigned!.id,
    JSON.stringify(copy!.templates),
  ]);
  expect(
    (
      await db.query("select * from public.exercises where id = $1", [
        exercise!.id,
      ])
    ).rows,
  ).toEqual([]);
  await actor(db, secondMember);
  expect(
    (
      await db.query(
        "select name from public.training_programs where id = $1",
        [other!.id],
      )
    ).rows,
  ).toEqual([{ name: "Coach plan" }]);
  expect(
    (
      await db.query(
        "select name from public.training_programs where id = $1",
        [assigned!.id],
      )
    ).rows,
  ).toEqual([]);
});
