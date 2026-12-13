import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { actor, migrate } from "./fixture";
import { categories } from "../../src/features/engagement/badge-catalog";
import {
  engagementEn,
  engagementNl,
} from "../../src/features/engagement/locales";

let db: PGlite;
const owner = "10000000-0000-4000-8000-000000000081";
const other = "10000000-0000-4000-8000-000000000082";
beforeAll(async () => {
  db = await migrate();
  for (const [id, name] of [
    [owner, "owner"],
    [other, "other"],
  ] as const) {
    await db.query("insert into auth.users values($1,now())", [id]);
    await actor(db, id);
    await db.query(
      "select public.complete_onboarding($1,'Badge Tester','bolt','en','Europe/Brussels','metric',true)",
      [name],
    );
    await db.exec("select public.set_gamification(true);reset role");
  }
});
afterAll(async () => {
  await db?.close();
});
async function badges() {
  const result = await db.query<{
    id: string;
    progress: number;
    earned_xp: number;
  }>("select * from public.my_achievements()");
  return Object.fromEntries(result.rows.map((row) => [row.id, row]));
}
it("covers every database badge once in both languages and keeps locked progress numeric", async () => {
  await actor(db, owner);
  const rows = await badges();
  const ids = Object.keys(rows).sort();
  expect(ids).toEqual(Object.values(categories).flat().sort());
  for (const language of [engagementEn, engagementNl]) {
    expect(Object.keys(language.criteria).sort()).toEqual(ids);
    expect(ids.every((id) => id in language)).toBe(true);
  }
  expect(Object.values(rows).every((row) => row.progress === 0)).toBe(true);
});
it("uses the assigned April 1 day, excludes plans and future dates, isolates owners and corrects XP", async () => {
  await actor(db, owner);
  const draft = {
    origin: "custom",
    title: "Lunch",
    logged_on: "2022-04-01",
    logged_time: "00:05",
    quantity: 1,
    notes: "",
    values_per_unit: {
      kcal: 200,
      protein: null,
      carbs: null,
      fat: null,
      saturated: null,
      unsaturated: null,
    },
  };
  const save = "select public.save_diary_entry($1,$2,false) as id";
  const entry = (
    await db.query<{ id: string }>(save, [
      null,
      JSON.stringify({ ...draft, status: "planned" }),
    ])
  ).rows[0]!.id;
  await db.exec(
    "insert into public.water_entries(logged_on,millilitres) values ('2022-03-31',100),('2022-04-02',100),('2099-04-01',100)",
  );
  expect((await badges()).april_first_1?.earned_xp).toBe(0);
  await db.query(save, [
    entry,
    JSON.stringify({ ...draft, status: "consumed" }),
  ]);
  expect((await badges()).prep_7?.progress).toBe(1);
  expect((await badges()).april_first_1?.earned_xp).toBe(75);
  await actor(db, other);
  expect((await badges()).april_first_1?.earned_xp).toBe(0);
  await expect(
    db.query("select private.achievement_facts($1,'UTC',current_date)", [
      owner,
    ]),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, owner);
  await db.query(save, [
    entry,
    JSON.stringify({ ...draft, status: "planned" }),
  ]);
  expect((await badges()).april_first_1?.earned_xp).toBe(0);
  expect((await badges()).prep_7?.progress).toBe(0);
});
it("counts historical streaks, completed sets across a year boundary, and distinct goal days", async () => {
  await actor(db, other);
  await db.exec(`
 select public.save_habit(null,'Walk','');
 insert into public.habit_completions(habit_id,completed_on) select id,date '2021-12-30'+i from public.habits cross join generate_series(0,6) i;
 insert into public.goals(name,description,deadline) select 'Goal '||i,'Test',current_date+10 from generate_series(1,5)i;
 update public.goals set outcome='completed', archived=true;
 reset role;
 `);
  await db.query(
    `insert into public.workouts(owner_id,title,workout_day,status,actual)
 select $1,'Test',date '2021-12-27'+7*i,'completed',
 '[{"exercise_id":"a","sets":[{"status":"completed"}]},{"exercise_id":"b","sets":[{"status":"skipped"}]}]'::jsonb from generate_series(0,2)i`,
    [other],
  );
  await actor(db, other);
  const rows = await badges();
  expect(rows.streak_7?.progress).toBe(7);
  expect(rows.new_year_1?.earned_xp).toBe(75);
  expect(rows.weeks_3?.progress).toBe(3);
  expect(rows.exercises_10?.progress).toBe(1);
  expect(rows.completed_5?.progress).toBe(1);
  expect(rows.early_1?.earned_xp).toBe(50);
  await db.exec("update public.goals set archived=false");
  expect((await badges()).early_1?.earned_xp).toBe(0);
});
