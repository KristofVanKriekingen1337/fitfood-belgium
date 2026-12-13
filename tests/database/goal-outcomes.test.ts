import { expect, it } from "vitest";
import { actor, migrate } from "./fixture";

it("preserves old goals, archives outcomes atomically and protects the owner's reward", async () => {
  const member = "50000000-0000-4000-8000-000000000081";
  const other = "50000000-0000-4000-8000-000000000082";
  const db = await migrate(async (db, file) => {
    if (!file.endsWith("_goal_outcomes.sql")) return;
    for (const [id, name] of [
      [member, "owner_goals"],
      [other, "other_goals"],
    ] as const) {
      await db.query(
        "insert into auth.users (id,email_confirmed_at) values ($1,now())",
        [id],
      );
      await actor(db, id);
      await db.query(
        "select public.complete_onboarding($1,'Test Member','bolt','en','UTC','metric',true)",
        [name],
      );
      await db.exec("reset role");
    }
    await db.query(
      "insert into public.goals(owner_id,name,kind,target,archived) values ($1,'Earlier goal','manual',5,true)",
      [member],
    );
  });
  try {
    await actor(db, member);
    expect(
      (await db.query("select reward,outcome,archived from public.goals")).rows,
    ).toEqual([{ reward: null, outcome: null, archived: true }]);
    await db.exec(
      "insert into public.goals(name,description,deadline,reward) values ('Run','Five kilometres',current_date,'New shoes')",
    );
    const change = "update public.goals set ";
    const where = " where name='Run'";
    for (const invalid of [
      "reward='   '",
      "reward=repeat('a',251)",
      "outcome='completed'",
      "archived=true,outcome='unknown'",
    ]) {
      await expect(db.query(change + invalid + where)).rejects.toMatchObject({
        code: "23514",
      });
    }
    const finish =
      change +
      "archived=true, outcome=$1" +
      where +
      " and not archived returning archived,outcome,reward";
    expect((await db.query(finish, ["completed"])).rows).toEqual([
      { archived: true, outcome: "completed", reward: "New shoes" },
    ]);
    expect((await db.query(finish, ["failed"])).rows).toEqual([]);
    await expect(
      db.query(change + "outcome='failed'" + where),
    ).rejects.toMatchObject({ code: "23514" });
    expect(
      (
        await db.query(
          change + "archived=false" + where + " returning reward,outcome",
        )
      ).rows,
    ).toEqual([{ reward: "New shoes", outcome: null }]);
    expect((await db.query(finish, ["failed"])).rows).toEqual([
      { archived: true, outcome: "failed", reward: "New shoes" },
    ]);
    await actor(db, other);
    expect(
      (await db.query("select outcome,reward from public.goals")).rows,
    ).toEqual([]);
    expect(
      (await db.query(change + "reward='Other',archived=false returning id"))
        .rows,
    ).toEqual([]);
    await db.exec("reset role");
    await db.query(
      "insert into private.user_roles(user_id,role) values ($1,'trainer')",
      [other],
    );
    await actor(db, member);
    const relation = (
      await db.query<{ id: string }>(
        "select public.request_coaching($1) as id",
        [other],
      )
    ).rows[0]!.id;
    await actor(db, other);
    const read = "select reward,outcome from public.goals where name='Run'";
    expect((await db.query(read)).rows).toEqual([]);
    await db.query("select public.change_coaching($1,'accepted')", [relation]);
    expect((await db.query(read)).rows).toEqual([
      { reward: "New shoes", outcome: "failed" },
    ]);
    expect(
      (
        await db.query(
          "update public.goals set reward=null,archived=false returning id",
        )
      ).rows,
    ).toEqual([]);
    await db.query("select public.change_coaching($1,'disconnected')", [
      relation,
    ]);
    expect((await db.query(read)).rows).toEqual([]);
    await db.exec("reset role");
    await db.query(
      "update private.account_controls set status='suspended' where user_id=$1",
      [member],
    );
    await actor(db, member);
    expect((await db.query(read)).rows).toEqual([]);
    expect(
      (await db.query("update public.goals set archived=false returning id"))
        .rows,
    ).toEqual([]);
    await actor(db);
    await expect(
      db.query("select reward,outcome from public.goals"),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    await db.close();
  }
});
