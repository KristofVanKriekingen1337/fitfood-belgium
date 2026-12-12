import sharp from "sharp";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const settings = Object.fromEntries(
  [
    ...execFileSync("supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).matchAll(/^([A-Z_]+)="([^"\r\n]*)"\r?$/gm),
  ].map((match) => [match[1], match[2]]),
);
const api = settings.API_URL;
const mail =
  settings.MAILPIT_URL || settings.INBUCKET_URL || "http://127.0.0.1:54324";
const local = (value) =>
  ["127.0.0.1", "localhost"].includes(new URL(value).hostname);
assert(
  api && local(api) && local(mail),
  "Integration tests require a local Supabase and mail catcher.",
);
assert(
  settings.ANON_KEY && settings.SERVICE_ROLE_KEY,
  "The local Supabase keys are required.",
);

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, flowType: "pkce" },
};
const management = createClient(api, settings.SERVICE_ROLE_KEY, clientOptions);
const first = createClient(api, settings.ANON_KEY, clientOptions);
const second = createClient(api, settings.ANON_KEY, clientOptions);
const suffix = randomUUID().slice(0, 10).replace("-", "");
const email = "fitfood+" + suffix + "@example.test";
const password = "Local-Auth-" + randomUUID();
const redirect = "http://127.0.0.1:5173/";
const temporary = [];

async function response(request) {
  const { data, error } = await request;
  assert.ifError(error);
  return data;
}

async function mailLink(address, type) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const listing = await fetch(new URL("/api/v1/messages", mail)).then(
      (result) => result.json(),
    );
    const messages = (listing.messages ?? []).filter((item) =>
      item.To.some(({ Address }) => Address === address),
    );
    for (const item of messages) {
      const body = await fetch(
        new URL("/api/v1/message/" + item.ID, mail),
      ).then((result) => result.json());
      const candidates = Array.from(
        (body.HTML ?? "").matchAll(/href="([^"]+)"/g),
        (match) => match[1],
      );
      for (const candidate of candidates) {
        const url = new URL(candidate.replaceAll("&amp;", "&"));
        if (
          url.origin === new URL(redirect).origin &&
          url.searchParams.get("type") === type &&
          url.searchParams.has("token_hash")
        )
          return url.searchParams.get("token_hash");
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error("The expected local authentication email did not arrive.");
}

function onboard(client, name) {
  return response(
    client.rpc("complete_onboarding", {
      p_username: name,
      p_display_name: "Local Integration",
      p_avatar: "bolt",
      p_language: "en",
      p_timezone: "Europe/Brussels",
      p_units: "metric",
      p_adult: true,
    }),
  );
}

function requestDeletion(token, body, origin = new URL(redirect).origin) {
  return fetch(new URL("/functions/v1/delete-account", api), {
    method: "POST",
    headers: {
      apikey: settings.ANON_KEY,
      origin,
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

try {
  const registered = await response(
    first.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirect },
    }),
  );
  assert(registered.user && !registered.session);
  temporary.push(registered.user.id);
  const verify = await mailLink(email, "email");
  await response(second.auth.verifyOtp({ type: "email", token_hash: verify }));
  await onboard(second, "auth_" + suffix);
  await response(first.auth.signInWithPassword({ email, password }));
  const profile = await response(
    first.from("profiles").select("user_id").single(),
  );
  assert.equal(profile.user_id, registered.user.id);

  const unrelated = await response(
    management.auth.admin.createUser({
      email: "private+" + suffix + "@example.test",
      password,
      email_confirm: true,
    }),
  );
  temporary.push(unrelated.user.id);
  const stranger = createClient(api, settings.ANON_KEY, clientOptions);
  await response(
    stranger.auth.signInWithPassword({ email: unrelated.user.email, password }),
  );
  await onboard(stranger, "other_" + suffix);
  assert.deepEqual(
    await response(
      stranger
        .from("profiles")
        .select("user_id")
        .eq("user_id", profile.user_id),
    ),
    [],
  );
  const denied = await stranger
    .from("profiles")
    .update({ display_name: "Denied" })
    .eq("user_id", profile.user_id);
  assert.equal(denied.error?.code, "42501");

  // Use a solid-color JPEG to exercise real Storage without publishing source photos.
  const session = await response(first.auth.getSession());
  const upload = (body) =>
    fetch(new URL("/functions/v1/exercise-image", api), {
      method: "POST",
      headers: {
        origin: new URL(redirect).origin,
        apikey: settings.ANON_KEY,
        authorization: "Bearer " + session.session.access_token,
        "content-type": "image/jpeg",
      },
      body,
    });
  assert.equal((await upload(new Uint8Array([0, 1, 2]))).status, 403);
  assert.equal(
    (
      await first.rpc("save_exercise", {
        p_id: null,
        p_data: {
          name_en: "Denied",
          category: "strength",
          fields: ["reps"],
          rest_seconds: 90,
        },
      })
    ).error?.code,
    "42501",
  );
  // Grant a trainer role only to this disposable, newly registered local fixture.
  assert.match(profile.user_id, /^[0-9a-f-]{36}$/);
  execFileSync("docker", [
    "exec",
    "supabase_db_fitfood-belgium",
    "psql",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    "insert into private.user_roles(user_id,role) values ('" +
      profile.user_id +
      "','trainer')",
  ]);
  assert.equal((await upload(new Uint8Array([0, 1, 2]))).status, 400);
  const jpeg = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#151515" },
  })
    .jpeg()
    .toBuffer();
  const uploaded = await upload(jpeg);
  assert.equal(uploaded.status, 200);
  const { path } = await uploaded.json();
  assert(path.startsWith("user/" + profile.user_id + "/"));
  const bucket = "exercise-images";
  try {
    const record = {
      name_en: "Storage test",
      category: "strength",
      images: [path],
      fields: ["reps"],
      rest_seconds: 90,
      instructions: ["First", "Next"],
    };
    const exercise_id = await response(
      first.rpc("save_exercise", { p_id: null, p_data: record }),
    );
    await response(first.from("exercise_favorites").insert({ exercise_id }));
    const favorite = await response(
      first
        .from("exercises")
        .select("images,exercise_favorites!inner(exercise_id)")
        .eq("id", exercise_id)
        .single(),
    );
    assert.deepEqual(favorite, {
      images: [path],
      exercise_favorites: [{ exercise_id }],
    });
    const link = await response(
      first.storage.from(bucket).createSignedUrl(path, 60),
    );
    const image = await fetch(link.signedUrl);
    assert.equal(image.status, 200);
    assert.equal(
      (await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format,
      "jpeg",
    );
    assert(
      (await stranger.storage.from(bucket).createSignedUrl(path, 60)).error,
    );
    assert(
      (await stranger.rpc("save_exercise", { p_id: null, p_data: record }))
        .error,
    );
    assert((await stranger.rpc("import_exercise_batch", { batch: [] })).error);
    assert(
      (
        await first.storage
          .from(bucket)
          .upload("user/" + profile.user_id + "/bypass.jpg", jpeg, {
            contentType: "image/jpeg",
          })
      ).error,
    );
  } finally {
    await response(management.storage.from(bucket).remove([path]));
  }

  const tag = { logged_on: "2020-02-13", tag: "sick" };
  for (let attempt = 0; attempt < 2; attempt++) {
    await response(
      first.from("diary_day_tags").upsert(tag, {
        onConflict: "owner_id,logged_on,tag",
        ignoreDuplicates: true,
      }),
    );
  }
  assert.deepEqual(
    await response(
      first.from("diary_day_tags").select("tag").eq("logged_on", tag.logged_on),
    ),
    [{ tag: "sick" }],
  );
  await response(
    stranger
      .from("diary_day_tags")
      .delete()
      .eq("owner_id", profile.user_id)
      .eq("logged_on", tag.logged_on),
  );
  assert.deepEqual(
    await response(
      stranger
        .from("diary_day_tags")
        .select("tag")
        .eq("owner_id", profile.user_id),
    ),
    [],
  );
  assert.deepEqual(
    await response(
      first.from("diary_day_tags").select("tag").eq("logged_on", tag.logged_on),
    ),
    [{ tag: "sick" }],
  );
  await response(
    first
      .from("diary_day_tags")
      .delete()
      .eq("owner_id", profile.user_id)
      .eq("logged_on", tag.logged_on)
      .eq("tag", tag.tag),
  );
  assert.deepEqual(
    await response(
      first.from("diary_day_tags").select("tag").eq("logged_on", tag.logged_on),
    ),
    [],
  );

  await response(
    first.auth.resetPasswordForEmail(email, { redirectTo: redirect }),
  );
  const recovery = await mailLink(email, "recovery");
  const restored = createClient(api, settings.ANON_KEY, clientOptions);
  await response(
    restored.auth.verifyOtp({ type: "recovery", token_hash: recovery }),
  );
  const changedPassword = password + "-updated";
  await response(restored.auth.updateUser({ password: changedPassword }));
  const recent = await response(
    first.auth.signInWithPassword({ email, password: changedPassword }),
  );
  const token = recent.session.access_token;
  assert.equal(
    (await requestDeletion(undefined, { confirm: true })).status,
    401,
  );
  assert.equal(
    (
      await requestDeletion(
        token,
        { confirm: true },
        "https://untrusted.example.test",
      )
    ).status,
    403,
  );
  assert.equal((await requestDeletion(token, { confirm: false })).status, 400);
  assert.equal(
    (
      await requestDeletion(token, {
        confirm: true,
        user_id: unrelated.user.id,
      })
    ).status,
    400,
  );

  const { session: revoked } = await response(stranger.auth.getSession());
  await response(stranger.auth.signOut({ scope: "local" }));
  assert(
    [401, 403].includes(
      (await requestDeletion(revoked.access_token, { confirm: true })).status,
    ),
  );

  await response(first.from("diary_day_tags").insert(tag));
  const deleted = await requestDeletion(token, { confirm: true });
  assert.equal(deleted.status, 200);
  temporary.splice(temporary.indexOf(profile.user_id), 1);
  assert.deepEqual(await deleted.json(), { outcome: "deleted" });
  assert.equal((await requestDeletion(token, { confirm: true })).status, 401);
  assert.equal(
    (await management.auth.admin.getUserById(profile.user_id)).error?.status,
    404,
  );
  assert.equal(
    (await response(management.auth.admin.getUserById(unrelated.user.id))).user
      .id,
    unrelated.user.id,
  );
  assert.deepEqual(
    await response(
      management
        .from("profiles")
        .select("user_id")
        .eq("user_id", profile.user_id),
    ),
    [],
  );
  assert.deepEqual(
    await response(
      management
        .from("diary_day_tags")
        .select("tag")
        .eq("owner_id", profile.user_id),
    ),
    [],
  );
  console.log(
    "Local Supabase verified authentication, onboarding, cross-account denial and self-service deletion.",
  );
} finally {
  for (const id of temporary)
    await response(management.auth.admin.deleteUser(id));
}
