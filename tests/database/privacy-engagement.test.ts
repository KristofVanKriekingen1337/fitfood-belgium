import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actor, migrate } from "./fixture";

let db: PGlite;
const member = "50000000-0000-4000-8000-000000000001";
const session = "50000000-0000-4000-8000-000000000002";

beforeAll(async () => {
  db = await migrate();
  await db.query(
    "insert into auth.users values ($1, now(), 'fictional@example.test')",
    [member],
  );
  await db.query(
    "insert into auth.sessions values ($1, $2, now() + interval '1 hour')",
    [session, member],
  );
  await actor(db, member);
  await db.exec(
    "select public.complete_onboarding('fictional', 'Fictional Member', 'bolt', 'en', 'UTC', 'metric', true)",
  );
});

afterAll(async () => {
  await db?.close();
});

it("awards supported XP once and removes the award after its evidence disappears", async () => {
  await actor(db, member);
  expect(
    (await db.query("select * from public.my_achievements()")).rows,
  ).toEqual([]);
  await db.exec(
    "select public.set_gamification(true); select public.set_gamification(true)",
  );
  for (let offset = 0; offset < 10; offset++) {
    if (offset === 0)
      await db.exec("select public.save_habit(null, 'Test habit', '')");
    await db.query(
      "insert into public.habit_completions(habit_id, completed_on) select id, current_date - $1::integer from public.habits",
      [offset],
    );
  }
  const read =
    "select earned_xp from public.my_achievements() where id = 'ten_habit_days'";
  expect((await db.query(read)).rows).toEqual([{ earned_xp: 50 }]);
  expect((await db.query(read)).rows).toEqual([{ earned_xp: 50 }]);
  await expect(
    db.query(
      "insert into private.earned_achievements (owner_id, achievement_id, awarded_xp) values ($1, 'first_workout', 999)",
      [member],
    ),
  ).rejects.toMatchObject({ code: "42501" });
  await db.exec(
    "delete from public.habit_completions where completed_on = current_date",
  );
  expect((await db.query(read)).rows).toEqual([{ earned_xp: 0 }]);
});

it("saves personal goals with only details and preserves earlier tracking on edit", async () => {
  await actor(db, member);
  const createGoal =
    "insert into public.goals (name, description, deadline) values ($1,$2,$3)";
  const title = "Reach my weight goal";
  await db.query(createGoal, [
    title,
    "Review my weight each week",
    "2027-06-04",
  ]);
  await expect(
    db.query(createGoal, ["Incomplete goal", "A description", null]),
  ).rejects.toMatchObject({ code: "23514" });
  await expect(
    db.query(createGoal, ["Incomplete goal", "  ", "2027-06-04"]),
  ).rejects.toMatchObject({ code: "23514" });
  await db.exec(`
    insert into public.goals (name, kind, category, target, manual_progress)
    values ('Earlier goal', 'manual', 'Training', 12, 4);
    update public.goals set name = 'Revised earlier goal',
      description = 'Three sets of twelve', deadline = '2027-06-04'
    where name = 'Earlier goal';
  `);
  expect(
    (
      await db.query(
        "select name, kind, target, category, manual_progress from public.goals order by name",
      )
    ).rows,
  ).toEqual([
    {
      name: title,
      kind: null,
      target: null,
      category: null,
      manual_progress: "0.000",
    },
    {
      name: "Revised earlier goal",
      kind: "manual",
      target: "12.000",
      category: "Training",
      manual_progress: "4.000",
    },
  ]);
  const other = "50000000-0000-4000-8000-000000000003";
  await db.exec("reset role");
  await db.query(
    "insert into auth.users (id, email_confirmed_at) values ($1,now())",
    [other],
  );
  await actor(db, other);
  await db.exec(
    "select public.complete_onboarding('other_goal_owner', 'Other Member', 'bolt', 'en', 'UTC', 'metric', true)",
  );
  expect((await db.query("select id from public.goals")).rows).toEqual([]);
  expect(
    (
      await db.query(
        "update public.goals set description = 'Wrong owner' returning id",
      )
    ).rows,
  ).toEqual([]);
});

it("limits deletion to server checks and cascades personal records when Auth removes an identity", async () => {
  await actor(db, member);
  await expect(
    db.query("select public.active_deletion_session($1,$2)", [member, session]),
  ).rejects.toMatchObject({ code: "42501" });
  await db.exec("reset role; set role service_role");
  expect(
    (
      await db.query("select public.active_deletion_session($1,$2) as active", [
        member,
        session,
      ])
    ).rows,
  ).toEqual([{ active: true }]);
  await db.exec("reset role");
  await db.query("delete from auth.users where id = $1", [member]);
  expect(
    (
      await db.query("select * from public.profiles where user_id = $1", [
        member,
      ])
    ).rows,
  ).toEqual([]);
  expect(
    (
      await db.query("select * from public.habits where owner_id = $1", [
        member,
      ])
    ).rows,
  ).toEqual([]);
  expect(
    (
      await db.query(
        "select action from private.audit_logs where action = 'account_deleted'",
      )
    ).rows,
  ).toEqual([{ action: "account_deleted" }]);
});
