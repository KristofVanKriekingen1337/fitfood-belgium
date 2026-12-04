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
