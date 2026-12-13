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

it("lists only an active trainer’s accepted trainees and supports accented names and pagination", async () => {
  await db.exec("reset role");
  await db.query(
    "update public.profiles set display_name = 'Élodie Test' where user_id = $1",
    [trainee],
  );
  const search = "select id, display_name from public.my_trainees($1, $2)";
  await actor(db, trainee);
  expect((await db.query(search, ["", 0])).rows).toEqual([]);
  await actor(db, trainer);
  expect((await db.query(search, ["elodie", 0])).rows).toEqual([
    { id: relation, display_name: "Élodie Test" },
  ]);
  expect((await db.query(search, ["@trainee", 0])).rows).toEqual([
    { id: relation, display_name: "Élodie Test" },
  ]);
  expect((await db.query(search, ["elodie", 1])).rows).toEqual([]);
  await actor(db, otherTrainer);
  expect((await db.query(search, ["", 0])).rows).toEqual([
    { id: otherRelation, display_name: "Élodie Test" },
  ]);
  await actor(db, pendingTrainer);
  expect((await db.query(search, ["", 0])).rows).toEqual([]);
  await actor(db);
  await expect(db.query(search, ["", 0])).rejects.toMatchObject({
    code: "42501",
  });
});

it("keeps coaching info private until individually shared and lets the owner withdraw access", async () => {
  await actor(db, trainee);
  const save =
    "insert into public.trainee_coaching_info (owner_id, allergies, notes) values ($1, $2, $3) on conflict (owner_id) do update set owner_id = excluded.owner_id, allergies = excluded.allergies, notes = excluded.notes";
  await db.query(save, [trainee, "Sesame", "Prefers short workouts"]);
  await expect(db.query(save, [otherTrainer, "", ""])).rejects.toMatchObject({
    code: "42501",
  });
  const share =
    "insert into public.trainee_coaching_info_shares (relationship_id) values ($1) on conflict do nothing";
  const readInfo =
    "select allergies from public.trainee_coaching_info where owner_id = $1";
  await actor(db, trainer);
  expect((await db.query(readInfo, [trainee])).rows).toEqual([]);
  await expect(db.query(share, [relation])).rejects.toMatchObject({
    code: "42501",
  });
  await actor(db, trainee);
  await expect(db.query(share, [pendingRelation])).rejects.toMatchObject({
    code: "42501",
  });
  await db.query(share, [relation]);
  await db.query(share, [relation]);
  await db.query(save, [trainee, "Sesame and soy", ""]);
  await actor(db, trainer);
  expect((await db.query(readInfo, [trainee])).rows).toEqual([
    { allergies: "Sesame and soy" },
  ]);
  expect(
    (
      await db.query(
        "update public.trainee_coaching_info set allergies = '' where owner_id = $1 returning owner_id",
        [trainee],
      )
    ).rows,
  ).toEqual([]);
  expect(
    (
      await db.query<{ data: Record<string, unknown> }>(
        "select public.export_my_data() as data",
      )
    ).rows[0]?.data.coaching_info,
  ).toBeNull();
  for (const subject of [otherTrainer, pendingTrainer]) {
    await actor(db, subject);
    expect((await db.query(readInfo, [trainee])).rows).toEqual([]);
  }
  await actor(db);
  await expect(db.query(readInfo, [trainee])).rejects.toMatchObject({
    code: "42501",
  });
  await actor(db, trainee);
  await db.query(
    "delete from public.trainee_coaching_info_shares where relationship_id = $1",
    [relation],
  );
  await actor(db, trainer);
  expect((await db.query(readInfo, [trainee])).rows).toEqual([]);
});

it("limits each video and conversation to its participants and ends trainer access on disconnection", async () => {
  const share =
    "insert into public.coaching_videos (relationship_id, youtube_id, recorded_on, caption) values ($1, $2, '2026-12-01', 'Please check my form') returning id";
  const reply =
    "insert into public.coaching_video_comments (video_id, body) values ($1, $2) returning author_id";
  const youtube = "abcdefghijk";
  const notifications =
    "select event, coaching_video_id, related_id from public.notifications where coaching_video_id = $1 order by created_at, id";
  await actor(db, trainee);
  await expect(
    db.query(share, [pendingRelation, youtube]),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(
    db.query(share, [relation, "https://example.test/"]),
  ).rejects.toMatchObject({ code: "23514" });
  const [video] = (await db.query<{ id: string }>(share, [relation, youtube]))
    .rows;
  const [second] = (await db.query<{ id: string }>(share, [relation, youtube]))
    .rows;
  expect(second?.id).not.toBe(video?.id);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([]);
  await db.query(
    "insert into public.trainee_coaching_info_shares values ($1)",
    [relation],
  );
  await actor(db, otherTrainer);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([]);
  expect(
    (await db.query("select id from public.coaching_videos")).rows,
  ).toEqual([]);
  await expect(
    db.query(reply, [video!.id, "Should not be visible"]),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, trainer);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([
    {
      event: "coaching_video_requested",
      coaching_video_id: video!.id,
      related_id: null,
    },
  ]);
  await expect(
    db.query(
      "insert into public.notifications (owner_id, event, coaching_video_id) values ($1, 'coaching_video_replied', $2)",
      [trainer, video!.id],
    ),
  ).rejects.toMatchObject({ code: "42501" });
  expect(
    (await db.query("select id from public.coaching_videos")).rows,
  ).toHaveLength(2);
  await expect(db.query(share, [relation, youtube])).rejects.toMatchObject({
    code: "42501",
  });
  await expect(
    db.query(
      "insert into public.coaching_video_comments (video_id, author_id, body) values ($1, $2, 'Fake')",
      [video!.id, trainee],
    ),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(db.query(reply, [video!.id, " \n\t "])).rejects.toMatchObject({
    code: "23514",
  });
  expect(
    (await db.query(reply, [video!.id, "Try a slower descent"])).rows,
  ).toEqual([{ author_id: trainer }]);
  expect((await db.query(notifications, [video!.id])).rows).toHaveLength(1);
  expect(
    (
      await db.query(
        "delete from public.coaching_videos where id = $1 returning id",
        [video!.id],
      )
    ).rows,
  ).toEqual([]);
  const exportTrainer = (
    await db.query<{ data: Record<string, unknown> }>(
      "select public.export_my_data() as data",
    )
  ).rows[0]!.data;
  expect(exportTrainer.coaching_videos).toEqual([]);
  expect(exportTrainer.coaching_video_comments).toEqual([
    expect.objectContaining({ body: "Try a slower descent" }),
  ]);
  await db.exec("reset role");
  await db.query(
    "update private.account_controls set status = 'suspended' where user_id = $1",
    [trainer],
  );
  await actor(db, trainer);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([]);
  expect((await db.query("select id from public.my_trainees()")).rows).toEqual(
    [],
  );
  expect(
    (await db.query("select id from public.coaching_videos")).rows,
  ).toEqual([]);
  expect(
    (await db.query("select id from public.coaching_video_comments")).rows,
  ).toEqual([]);
  await db.exec("reset role");
  await db.query(
    "update private.account_controls set status = 'active' where user_id = $1",
    [trainer],
  );
  await actor(db, trainee);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([
    {
      event: "coaching_video_replied",
      coaching_video_id: video!.id,
      related_id: null,
    },
  ]);
  expect((await db.query(reply, [video!.id, "I will try that"])).rows).toEqual([
    { author_id: trainee },
  ]);
  await actor(db, trainer);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([
    {
      event: "coaching_video_requested",
      coaching_video_id: video!.id,
      related_id: null,
    },
    {
      event: "coaching_video_replied",
      coaching_video_id: video!.id,
      related_id: null,
    },
  ]);
  await actor(db, trainee);
  await db.query("select public.change_coaching($1, 'disconnected')", [
    relation,
  ]);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([]);
  await expect(
    db.query(reply, [video!.id, "Connection ended"]),
  ).rejects.toMatchObject({ code: "42501" });
  await actor(db, trainer);
  expect((await db.query(notifications, [video!.id])).rows).toEqual([]);
  expect((await db.query("select id from public.my_trainees()")).rows).toEqual(
    [],
  );
  expect(
    (await db.query("select id from public.coaching_videos")).rows,
  ).toEqual([]);
  expect(
    (await db.query("select id from public.coaching_video_comments")).rows,
  ).toEqual([]);
  expect(
    (await db.query("select allergies from public.trainee_coaching_info")).rows,
  ).toEqual([]);
  await actor(db, trainee);
  const exportTrainee = (
    await db.query<{ data: Record<string, unknown> }>(
      "select public.export_my_data() as data",
    )
  ).rows[0]!.data;
  expect(exportTrainee.coaching_videos).toHaveLength(2);
  expect(exportTrainee.coaching_video_comments).toEqual([
    expect.objectContaining({ body: "I will try that" }),
  ]);
  expect(
    (
      await db.query(
        "select id from public.coaching_video_comments where video_id = $1",
        [video!.id],
      )
    ).rows,
  ).toHaveLength(2);
  await db.query("delete from public.coaching_videos where id = $1", [
    video!.id,
  ]);
  expect(
    (
      await db.query(
        "select id from public.coaching_video_comments where video_id = $1",
        [video!.id],
      )
    ).rows,
  ).toEqual([]);
  await db.exec("reset role");
  expect((await db.query(notifications, [video!.id])).rows).toEqual([]);
});

it("scopes chat, receipts, attachments and idempotent retries to active participants", async () => {
  await db.exec("reset role;begin");
  try {
    const send = "select public.send_coaching_message($1,$2,$3,$4) as id";
    const read = "select body,author_id,read_at from public.coaching_messages";
    const unread = "select unread::int from public.unread_coaching_messages()";
    const input = [
      otherRelation,
      relation,
      "Please review https://youtu.be/0123456789a",
      ["0123456789a"],
    ];
    await actor(db, trainee);
    const first = (await db.query<{ id: number }>(send, input)).rows[0]!.id;
    expect((await db.query(send, input)).rows).toEqual([{ id: first }]);
    expect(
      (
        await db.query(
          "select id from public.coaching_videos where message_id=$1",
          [first],
        )
      ).rows,
    ).toHaveLength(1);
    await db.exec("savepoint retry");
    await expect(
      db.query(send, [...input.slice(0, 3), []]),
    ).rejects.toMatchObject({ code: "22023" });
    await db.exec("rollback to retry");
    const receipt =
      "select public.read_coaching_messages($1,array[$2::bigint])";
    await db.query(receipt, [otherRelation, first]);
    expect((await db.query(read)).rows).toEqual([
      { body: input[2], author_id: trainee, read_at: null },
    ]);
    expect((await db.query(unread)).rows).toEqual([]);
    await actor(db, trainer);
    expect((await db.query(read)).rows).toEqual([]);
    await db.query(receipt, [otherRelation, first]);
    await actor(db, otherTrainer);
    expect((await db.query(unread)).rows).toEqual([{ unread: 1 }]);
    await db.query(receipt, [otherRelation, first]);
    expect((await db.query(unread)).rows).toEqual([]);
    await db.query(send, [
      otherRelation,
      otherRelation,
      "Reply",
      ["abcdefghijk"],
    ]);
    await actor(db, trainee);
    expect((await db.query(unread)).rows).toEqual([{ unread: 1 }]);
    expect((await db.query(read)).rows).toHaveLength(2);
    expect(
      (
        await db.query(
          "delete from public.coaching_videos where author_id=$1 returning id",
          [otherTrainer],
        )
      ).rows,
    ).toEqual([]);
    expect(
      (
        await db.query(
          "select id from public.coaching_videos where author_id=$1",
          [otherTrainer],
        )
      ).rows,
    ).toHaveLength(1);
    await db.exec("reset role");
    await db.query(
      "update private.account_controls set status='suspended' where user_id=$1",
      [otherTrainer],
    );
    await actor(db, trainee);
    expect((await db.query(read)).rows).toEqual([]);
    await db.exec("reset role");
    await db.query(
      "update private.account_controls set status='active' where user_id=$1",
      [otherTrainer],
    );
    await actor(db, trainee);
    await db.query("select public.change_coaching($1,'disconnected')", [
      otherRelation,
    ]);
    await actor(db, otherTrainer);
    expect((await db.query(read)).rows).toEqual([]);
    expect((await db.query(unread)).rows).toEqual([]);
    await expect(
      db.query(send, [otherRelation, relation, "Disconnected", []]),
    ).rejects.toMatchObject({ code: "42501" });
    await db.exec("rollback");
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
  const send = "select public.send_coaching_message($1,$2,'test',$3)";
  for (const [who, thread] of [
    [trainer, otherRelation],
    [pendingTrainer, pendingRelation],
    [trainee, pendingRelation],
    [undefined, otherRelation],
  ]) {
    await actor(db, who);
    await expect(db.query(send, [thread, relation, []])).rejects.toMatchObject({
      code: "42501",
    });
  }
  await actor(db, trainee);
  await expect(
    db.query(send, [otherRelation, relation, ["abcdefghijk", "bad"]]),
  ).rejects.toMatchObject({ code: "23514" });
  expect(
    (await db.query("select id from public.coaching_messages")).rows,
  ).toEqual([]);
  await expect(
    db.query(
      "insert into public.coaching_messages(relationship_id,author_id,client_id,body) values($1,$2,$3,'forged')",
      [otherRelation, otherTrainer, relation],
    ),
  ).rejects.toMatchObject({ code: "42501" });
});
