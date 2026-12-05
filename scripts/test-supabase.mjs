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
  await response(
    first.auth.signInWithPassword({ email, password: changedPassword }),
  );
  console.log(
    "Local Supabase verified email confirmation, password recovery, account onboarding and cross-account API denial.",
  );
} finally {
  for (const id of temporary)
    await response(management.auth.admin.deleteUser(id));
}
