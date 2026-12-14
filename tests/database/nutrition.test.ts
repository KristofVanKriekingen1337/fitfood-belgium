import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actor, migrate } from "./fixture";

const owner = "20000000-0000-4000-8000-000000000001";
const neighbor = "20000000-0000-4000-8000-000000000002";
const blank = {
  kcal: null,
  protein: null,
  carbs: null,
  fat: null,
  saturated: null,
  unsaturated: null,
};
const foodRequest = {
  name: "Test Oats",
  category_id: "grains",
  basis: "g",
  protein: 20,
  barcodes: ["00345678"],
  servings: [{ name: "Scoop", quantity: 50 }],
};
let db: PGlite;

async function createFood() {
  const rows = await db.query<{ id: string }>(
    "select public.save_food(null, $1) as id",
    [JSON.stringify(foodRequest)],
  );
  return rows.rows[0]!.id;
}

async function saveEntry(
  draft: Record<string, unknown>,
  id?: string,
  refresh = false,
) {
  const { rows } = await db.query<{ id: string }>(
    "select public.save_diary_entry($1, $2, $3) as id",
    [
      id ?? null,
      JSON.stringify({
        logged_on: "2020-01-03",
        logged_time: "09:15",
        status: "consumed",
        quantity: 1,
        notes: "",
        ...draft,
      }),
      refresh,
    ],
  );
  return rows[0]!.id;
}

beforeAll(async () => {
  db = await migrate(async (legacy, filename) => {
    if (!filename.endsWith("_food_reference_nutrition.sql")) return;
    await legacy.exec(`
      insert into public.food_categories values ('custom','Custom','Eigen');
      insert into public.foods (name,category_id,basis,fat,saturated,servings) values
      ('Legacy Rice','rice','g',2,2.1,'[{"name":"Bowl","quantity":125}]'),
      ('Legacy Blend','custom','ml',null,null,'[]');
    `);
  });
  await db.query("insert into auth.users values ($1, now()), ($2, now())", [
    owner,
    neighbor,
  ]);
  for (const [id, username] of [
    [owner, "test_owner"],
    [neighbor, "test_neighbor"],
  ] as const) {
    await actor(db, id);
    await db.query(
      "select public.complete_onboarding($1, 'Test Member', 'bolt', 'en', 'UTC', 'metric', true)",
      [username],
    );
  }
});

afterAll(async () => {
  await db?.close();
});

describe("catalog and nutrition history", () => {
  it("keeps day tags private, unique and independent of logged food", async () => {
    const day = "2020-02-13";
    await actor(db, owner);
    for (const tag of ["sick", "work_event", "sick"]) {
      await db.query(
        "insert into public.diary_day_tags (logged_on, tag) values ($1, $2) on conflict (owner_id, logged_on, tag) do nothing",
        [day, tag],
      );
    }
    await expect(
      db.query(
        "insert into public.diary_day_tags (logged_on, tag) values ($1, 'unknown')",
        [day],
      ),
    ).rejects.toMatchObject({ code: "23514" });

    const entry = await saveEntry({
      logged_on: day,
      origin: "custom",
      title: "Test tagged lunch",
      values_per_unit: { ...blank, kcal: 200 },
    });
    await actor(db, neighbor);
    expect(
      (
        await db.query(
          "select tag from public.diary_day_tags where logged_on = $1",
          [day],
        )
      ).rows,
    ).toEqual([]);
    await expect(
      db.query(
        "insert into public.diary_day_tags (owner_id, logged_on, tag) values ($1, $2, 'other')",
        [owner, day],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await db.query(
      "delete from public.diary_day_tags where owner_id = $1 and logged_on = $2",
      [owner, day],
    );
    const neighborExport = await db.query<{ tags: unknown[] }>(
      "select public.export_my_data()->'diary_day_tags' as tags",
    );
    expect(neighborExport.rows[0]?.tags).toEqual([]);

    await actor(db);
    await expect(
      db.query("select tag from public.diary_day_tags"),
    ).rejects.toMatchObject({ code: "42501" });
    await actor(db, owner);
    const tags = () =>
      db.query(
        "select tag from public.diary_day_tags where logged_on = $1 order by tag",
        [day],
      );
    expect((await tags()).rows).toEqual([
      { tag: "sick" },
      { tag: "work_event" },
    ]);
    const ownExport = await db.query<{ tags: unknown[] }>(
      "select public.export_my_data()->'diary_day_tags' as tags",
    );
    expect(ownExport.rows[0]?.tags).toHaveLength(2);
    await db.query(
      "delete from public.diary_day_tags where logged_on = $1 and tag = 'sick'",
      [day],
    );
    expect((await tags()).rows).toEqual([{ tag: "work_event" }]);
    expect(
      (
        await db.query("select id from public.diary_entries where id = $1", [
          entry,
        ])
      ).rows,
    ).toEqual([{ id: entry }]);

    await db.exec("reset role");
    await db.query(
      "update private.account_controls set status = 'suspended' where user_id = $1",
      [owner],
    );
    await actor(db, owner);
    expect((await tags()).rows).toEqual([]);
    await expect(
      db.query(
        "insert into public.diary_day_tags (logged_on, tag) values ($1, 'other')",
        [day],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await db.exec("reset role");
    await db.query(
      "update private.account_controls set status = 'active' where user_id = $1",
      [owner],
    );
  });

  it("searches by barcode and prevents other catalog users from rewriting the creator's food", async () => {
    await actor(db, owner);
    const food = await createFood();
    await actor(db, neighbor);
    const match = await db.query(
      "select id, protein from public.search_foods('00345678')",
    );
    expect(match.rows).toContainEqual({ id: food, protein: "20.000" });
    await expect(
      db.query("select public.save_food($1, $2)", [
        food,
        JSON.stringify({ ...foodRequest, protein: 40 }),
      ]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.query("select public.save_food(null, $1)", [
        JSON.stringify({ ...foodRequest, fat: 4, saturated: 5 }),
      ]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("keeps historical foods, categories and serving definitions searchable", async () => {
    await actor(db, owner);
    const old = await db.query(
      "select category_id,reference_amount::float,saturated::float,servings,salt from public.search_foods('Legacy','pasta')",
    );
    expect(old.rows).toEqual([
      {
        category_id: "rice",
        reference_amount: 100,
        saturated: 2.1,
        servings: [{ name: "Bowl", quantity: 125 }],
        salt: null,
      },
    ]);
    expect(
      (
        await db.query(
          "select category_id from public.search_foods('Legacy','other')",
        )
      ).rows,
    ).toEqual([{ category_id: "custom" }]);
    expect(
      (
        await db.query(
          "select id from public.food_categories where mapped_to is null",
        )
      ).rows,
    ).toHaveLength(24);
  });

  it("normalizes food labels, maps legacy categories and preserves optional fields on legacy edits", async () => {
    await actor(db, owner);
    const input = {
      ...foodRequest,
      name: "Crisp rice",
      brand: "North Coast",
      category_id: "rice",
      reference_amount: 50,
      salt: 0.25,
      sugar: 0,
      links: [{ url: "https://shop.example/item" }],
    };
    const save = (data: object, id: string | null = null) =>
      db.query<{ id: string }>("select public.save_food($1,$2) id", [
        id,
        JSON.stringify(data),
      ]);
    const id = (await save(input)).rows[0]!.id;
    const find = () =>
      db.query(
        "select id,category_id,reference_amount::float,protein::float, fiber, sugar::float, salt::float, links->0->>'retailer' retailer from public.search_foods('orth','pasta') where id=$1",
        [id],
      );
    expect((await find()).rows[0]).toEqual({
      id,
      category_id: "pasta",
      reference_amount: 50,
      protein: 40,
      fiber: null,
      sugar: 0,
      salt: 0.5,
      retailer: "shop.example",
    });
    await db.query("insert into public.food_favorites(food_id) values($1)", [
      id,
    ]);
    await save(
      {
        ...foodRequest,
        category_id: "pasta",
        brand: "North Coast",
        name: "Crisp rice",
      },
      id,
    );
    expect((await find()).rows[0]).toMatchObject({
      salt: 0.5,
      protein: 20,
      reference_amount: 50,
    });
    expect(
      (
        await db.query(
          "select id from public.search_foods('risp',p_favorites=>true) where id=$1",
          [id],
        )
      ).rows,
    ).toHaveLength(1);
    await save({
      ...foodRequest,
      reference_amount: 30,
      fat: 1,
      saturated: 0.5,
      unsaturated: 0.65,
    });
    for (const invalid of [
      { reference_amount: 0 },
      { reference_amount: 1.1234 },
      { reference_amount: null },
      { reference_amount: 30, fat: 1, saturated: 0.5, unsaturated: 0.651 },
      { fiber: -1 },
      { sugar: -1 },
      { salt: -1 },
      { category_id: "" },
      { fat: 4, saturated: 4.1 },
      { fat: 4, unsaturated: 4.1 },
      { fat: 4, saturated: 3, unsaturated: 1.6 },
      { links: [{ url: "https://bad@host" }] },
      { links: [{ url: "javascript:alert(1)" }] },
      { servings: [{ name: "Cup", quantity: 0 }] },
    ]) {
      await expect(save({ ...foodRequest, ...invalid })).rejects.toMatchObject({
        code: "23514",
      });
    }
    await actor(db, neighbor);
    await expect(save(input, id)).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.query("select public.archive_food($1)", [id]),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("preserves the original nutrient and serving basis until explicitly refreshed", async () => {
    await actor(db, owner);
    const food = await createFood();
    const id = await saveEntry({
      origin: "food",
      food_id: food,
      unit: "Scoop",
    });
    await db.query("select public.save_food($1, $2)", [
      food,
      JSON.stringify({
        ...foodRequest,
        protein: 40,
        servings: [{ name: "Scoop", quantity: 75 }],
      }),
    ]);
    await saveEntry({ quantity: 2, notes: "Updated only personal fields" }, id);
    const query =
      "select quantity, values_per_unit->'protein' as protein, values_per_unit->'kcal' as kcal from public.diary_entries where id = $1";
    expect((await db.query(query, [id])).rows).toEqual([
      { quantity: "2.000", protein: 10, kcal: null },
    ]);
    await saveEntry({ quantity: 2 }, id, true);
    expect((await db.query(query, [id])).rows).toEqual([
      { quantity: "2.000", protein: 30, kcal: null },
    ]);
    await actor(db, neighbor);
    expect((await db.query(query, [id])).rows).toEqual([]);
    await expect(saveEntry({ quantity: 3 }, id)).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("uses measured weight for nutrition and copies the independent portion count", async () => {
    await actor(db, owner);
    const food = await createFood();
    const day = "2020-04-04";
    const entry = await saveEntry({
      logged_on: day,
      origin: "food",
      food_id: food,
      unit: "g",
      quantity: 85,
      portion_count: 2.5,
      portion_size: "Scoop",
    });
    const summary =
      "select quantity, unit, portion_count, portion_size, (values_per_unit->>'protein')::numeric * quantity as protein from public.diary_entries";
    const expected = {
      quantity: "85.000",
      unit: "g",
      portion_count: "2.500",
      portion_size: "Scoop",
      protein: expect.stringMatching(/^17(?:\.0+)?$/),
    };
    expect((await db.query(`${summary} where id = $1`, [entry])).rows).toEqual([
      expected,
    ]);
    await db.query("select public.copy_diary($1, $2, $3)", [
      day,
      "2020-04-05",
      entry,
    ]);
    expect(
      (await db.query(`${summary} where logged_on = $1`, ["2020-04-05"])).rows,
    ).toEqual([expected]);

    await expect(
      saveEntry({
        origin: "food",
        food_id: food,
        unit: "ml",
        quantity: 85,
        portion_count: 2.5,
      }),
    ).rejects.toMatchObject({ code: "22023" });
    await actor(db, neighbor);
    await expect(
      saveEntry({ quantity: 115, portion_count: 3 }, entry),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("preserves legacy values on notes edits and uses the original snapshot when overriding a weight", async () => {
    await actor(db, owner);
    const food = await createFood();
    const logged_on = "2020-04-07";
    const entry = await saveEntry({
      logged_on,
      origin: "food",
      food_id: food,
      unit: "Scoop",
      quantity: 2,
      category: "Original category",
    });
    await db.query("select public.save_food($1, $2)", [
      food,
      JSON.stringify({ ...foodRequest, protein: 40, servings: [] }),
    ]);
    const summary =
      "select unit, portion_count, portion_size, category, (values_per_unit->>'protein')::numeric * quantity as protein from public.diary_entries where id = $1";
    await saveEntry({ logged_on, quantity: 2, notes: "Edited notes" }, entry);
    expect((await db.query(summary, [entry])).rows).toEqual([
      {
        unit: "Scoop",
        portion_count: null,
        portion_size: null,
        category: "Original category",
        protein: expect.stringMatching(/^20(?:\.0+)?$/),
      },
    ]);

    const measured = { logged_on, quantity: 85, portion_count: 2 };
    await saveEntry(measured, entry);
    const retained = {
      unit: "g",
      portion_count: "2.000",
      portion_size: "Scoop",
      category: "Original category",
      protein: expect.stringMatching(/^17(?:\.0+)?$/),
    };
    expect((await db.query(summary, [entry])).rows).toEqual([retained]);
    await saveEntry({ logged_on, quantity: 85 }, entry);
    expect((await db.query(summary, [entry])).rows).toEqual([retained]);
    await saveEntry(measured, entry, true);
    expect((await db.query(summary, [entry])).rows).toEqual([
      { ...retained, protein: expect.stringMatching(/^34(?:\.0+)?$/) },
    ]);
  });

  it("retains a logged meal when its portions, ingredients and source change", async () => {
    await actor(db, owner);
    const food = await createFood();
    const make =
      "select public.save_meal($1, 'Test meal', '', $2, false, $3) as id";
    const { rows } = await db.query<{ id: string }>(make, [
      null,
      2,
      JSON.stringify([{ food_id: food, quantity: 150 }]),
    ]);
    const meal = rows[0]!.id;
    await actor(db, neighbor);
    await expect(
      saveEntry({ origin: "meal", meal_id: meal }),
    ).rejects.toMatchObject({ code: "22023" });
    await actor(db, owner);
    const entry = await saveEntry({ origin: "meal", meal_id: meal });
    await db.query(make, [
      meal,
      3,
      JSON.stringify([{ food_id: food, quantity: 300 }]),
    ]);
    await db.query("select public.remove_meal($1)", [meal]);
    expect(
      (
        await db.query(
          "select meal_id, values_per_unit->'protein' as protein from public.diary_entries where id = $1",
          [entry],
        )
      ).rows,
    ).toEqual([{ meal_id: null, protein: 15 }]);
  });

  it("keeps historical target revisions and records zeros distinctly", async () => {
    await actor(db, owner);
    const target =
      "select public.save_nutrition_targets(current_date + $1::integer, $2, '')";
    await db.query(target, [
      0,
      JSON.stringify({ ...blank, protein: 100, water: null }),
    ]);
    await db.query(target, [
      1,
      JSON.stringify({ ...blank, protein: 150, water: null }),
    ]);
    expect(
      (
        await db.query(
          "select targets->'protein' as protein, previous->'protein' as previous from public.nutrition_targets order by revision",
        )
      ).rows,
    ).toEqual([
      { protein: 100, previous: null },
      { protein: 150, previous: 100 },
    ]);
    await expect(
      db.query(target, [-1, JSON.stringify({ ...blank, water: null })]),
    ).rejects.toMatchObject({ code: "22023" });
    const zero = await saveEntry({
      origin: "custom",
      title: "Zero",
      values_per_unit: { ...blank, kcal: 0 },
    });
    expect(
      (
        await db.query(
          "select values_per_unit from public.diary_entries where id = $1",
          [zero],
        )
      ).rows,
    ).toEqual([{ values_per_unit: { ...blank, kcal: 0 } }]);
  });

  it("reports explicit zero, excludes the plan and protects personal exports", async () => {
    await actor(db, owner);
    await saveEntry({
      logged_on: "2020-01-04",
      origin: "custom",
      title: "Test observed zero",
      values_per_unit: { ...blank, kcal: 0 },
    });
    await saveEntry({
      logged_on: "2020-01-05",
      origin: "custom",
      title: "Test plan",
      status: "planned",
      values_per_unit: { ...blank, kcal: 450 },
    });
    const report =
      "select actual, target from public.nutrition_daily($1, '2020-01-04', '2020-01-05', 'kcal')";
    expect((await db.query(report, [owner])).rows).toEqual([
      { actual: "0.000", target: null },
      { actual: null, target: null },
    ]);
    await actor(db, neighbor);
    expect((await db.query(report, [owner])).rows).toEqual([]);
    const { rows } = await db.query<{ result: { diary: unknown[] } }>(
      "select public.export_my_data() as result",
    );
    expect(rows[0]?.result.diary).toEqual([]);
  });
});
