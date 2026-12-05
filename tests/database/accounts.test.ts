import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { optionalMenuItems } from "../../src/shared/menu-items";
import { actor, migrate } from "./fixture";

const trainee = "10000000-0000-4000-8000-000000000001";
const admin = "10000000-0000-4000-8000-000000000002";
const unverified = "10000000-0000-4000-8000-000000000003";
let db: PGlite;

const onboard =
  "select public.complete_onboarding($1, 'Test Member', 'bolt', 'en', 'Europe/Brussels', 'metric', $2)";
const ownStatus = "select status, trainer, admin from public.get_account()";

beforeAll(async () => {
  db = await migrate();
  await db.query(
    "insert into auth.users values ($1, now()), ($2, now()), ($3, null)",
    [trainee, admin, unverified],
  );
  await actor(db, admin);
  await db.query(onboard, ["test_admin", true]);
  await db.exec("reset role");
  await db.query(
    "insert into private.user_roles (user_id, role) values ($1, 'admin')",
    [admin],
  );
});

afterAll(async () => {
  await db?.close();
});

describe("account authorization", () => {
  it("denies anonymous and unverified operations and requires age attestation", async () => {
    await actor(db);
    await expect(db.query(ownStatus)).rejects.toMatchObject({ code: "42501" });
    await actor(db, unverified);
    expect((await db.query(ownStatus)).rows).toEqual([]);
    await expect(db.query(onboard, ["unverified", true])).rejects.toMatchObject(
      { code: "42501" },
    );
    await actor(db, trainee);
    await expect(
      db.query(onboard, ["test_trainee", false]),
    ).rejects.toMatchObject({ code: "42501" });
    expect((await db.query(ownStatus)).rows).toEqual([
      { status: "onboarding", trainer: false, admin: false },
    ]);
  });

  it("allows only scoped personal reads and prevents role, identity and audit writes", async () => {
    await actor(db, trainee);
    await db.query(onboard, ["test_trainee", true]);
    await db.query(onboard, ["different_name", true]);
    expect(
      (await db.query("select user_id, username from public.profiles")).rows,
    ).toEqual([{ user_id: trainee, username: "test_trainee" }]);
    await expect(
      db.query("update public.profiles set user_id = $1", [admin]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.query("insert into private.user_roles values ($1, 'admin', now())", [
        trainee,
      ]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.query("insert into private.audit_logs(action) values ('forged')"),
    ).rejects.toMatchObject({ code: "42501" });
    expect(
      (await db.query("select * from public.admin_members()")).rows,
    ).toEqual([]);
  });

  it("saves only supported menu preferences for the current active profile", async () => {
    const read = "select hidden_menu_items from public.profiles";
    const save = "select public.save_hidden_menu_items($1)";
    const allItems = optionalMenuItems.map(({ id }) => id).sort();
    await actor(db, trainee);
    expect((await db.query(read)).rows).toEqual([{ hidden_menu_items: [] }]);
    await db.query(save, [allItems]);
    await expect(db.query(save, [["privacy"]])).rejects.toMatchObject({
      code: "23514",
    });
    await expect(db.query(save, [[null]])).rejects.toMatchObject({
      code: "23514",
    });
    expect((await db.query(read)).rows).toEqual([
      { hidden_menu_items: allItems },
    ]);

    await db.query(save, [["diary", "coaching", "diary"]]);
    await db.query(
      "select public.update_profile('test_trainee', 'Test Member', 'bolt', 'en', 'Europe/Brussels', 'metric')",
    );
    expect((await db.query(read)).rows).toEqual([
      { hidden_menu_items: ["coaching", "diary"] },
    ]);

    await actor(db, admin);
    expect((await db.query(read)).rows).toEqual([{ hidden_menu_items: [] }]);
    await expect(
      db.query(
        "update public.profiles set hidden_menu_items = array['goals'] where user_id = $1",
        [trainee],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await actor(db);
    await expect(db.query(save, [[]])).rejects.toMatchObject({ code: "42501" });
    await actor(db, unverified);
    await expect(db.query(save, [[]])).rejects.toMatchObject({ code: "42501" });
    await actor(db, trainee);
    await db.query(save, [[]]);
    expect((await db.query(read)).rows).toEqual([{ hidden_menu_items: [] }]);
  });

  it("grants additive trainer rights only through authorized review and removes them on revocation", async () => {
    await actor(db, trainee);
    await db.query(
      "select public.apply_as_trainer('Biography', 'Training', 'Coaching', 'Experience', 'Motivation', '')",
    );
    const application = (
      await db.query<{ id: string }>(
        "select id from public.trainer_applications",
      )
    ).rows[0]!;
    const adminApplications =
      "select id, applicant_id, applicant_username, status from public.admin_trainer_applications()";
    expect((await db.query(adminApplications)).rows).toEqual([]);
    await actor(db);
    await expect(db.query(adminApplications)).rejects.toMatchObject({
      code: "42501",
    });
    await actor(db, trainee);
    await db.query(
      "select public.update_profile('updated_trainee', 'Test Member', 'bolt', 'en', 'Europe/Brussels', 'metric')",
    );
    const review =
      "select public.review_trainer($1, $2, 'Reviewed application')";
    await expect(
      db.query(review, [application.id, "approved"]),
    ).rejects.toMatchObject({ code: "42501" });
    await actor(db, admin);
    expect((await db.query(adminApplications)).rows).toEqual([
      {
        id: application.id,
        applicant_id: trainee,
        applicant_username: "updated_trainee",
        status: "pending",
      },
    ]);
    expect(
      (await db.query("select * from public.admin_trainer_applications(25)"))
        .rows,
    ).toEqual([]);
    await db.query(review, [application.id, "approved"]);
    await actor(db, trainee);
    expect((await db.query(ownStatus)).rows).toEqual([
      { status: "active", trainer: true, admin: false },
    ]);
    await actor(db, admin);
    await db.query(review, [application.id, "revoked"]);
    await actor(db, trainee);
    expect((await db.query(ownStatus)).rows).toEqual([
      { status: "active", trainer: false, admin: false },
    ]);
  });

  it("blocks an existing actor immediately after admin suspension", async () => {
    await actor(db, admin);
    await db.query(
      "select public.moderate_account($1, 'suspended', 'Test suspension')",
      [trainee],
    );
    await actor(db, trainee);
    expect((await db.query(ownStatus)).rows).toEqual([
      { status: "suspended", trainer: false, admin: false },
    ]);
    expect((await db.query("select * from public.profiles")).rows).toEqual([]);
    await expect(
      db.query(onboard, ["test_trainee", true]),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      db.query("select public.save_hidden_menu_items($1)", [["diary"]]),
    ).rejects.toMatchObject({ code: "42501" });
    await db.exec("reset role");
    const audit = await db.query<{ action: string }>(
      "select action from private.audit_logs where subject_id = $1 order by created_at",
      [trainee],
    );
    expect(audit.rows.map((row) => row.action)).toEqual([
      "trainer_approved",
      "trainer_revoked",
      "account_suspended",
    ]);
  });
});
