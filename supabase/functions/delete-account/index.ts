import { createClient } from "@supabase/supabase-js";

const permittedMethods = new Set(["password", "oauth", "otp", "magiclink", "recovery"]);
const clients = { auth: { persistSession: false, autoRefreshToken: false } };

Deno.serve(async (request) => {
  const origin = request.headers.get("origin") ?? "";
  const allowed = (Deno.env.get("FITFOOD_ALLOWED_ORIGINS") ?? "http://127.0.0.1:5173,http://localhost:5173")
    .split(",").map((value) => value.trim());
  if (!allowed.includes(origin)) return new Response(null, { status: 403 });
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-headers": "authorization,apikey,content-type,x-client-info",
    "access-control-allow-methods": "POST,OPTIONS",
    "cache-control": "no-store",
    vary: "origin",
  };
  const reply = (status: number, outcome: string) => Response.json({ outcome }, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, "invalid-request");
  if (Deno.env.get("FITFOOD_DELETE_ACCOUNT_ENABLED") !== "true") return reply(503, "unavailable");

  const token = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9._-]+)$/i)?.[1];
  if (!token) return reply(401, "sign-in-required");
  let confirmation: unknown;
  try {
    const body = await request.text();
    if (body.length > 200) return reply(400, "invalid-request");
    confirmation = JSON.parse(body);
  } catch {
    return reply(400, "invalid-request");
  }
  if (
    !confirmation || typeof confirmation !== "object" ||
    Object.keys(confirmation).length !== 1 ||
    !("confirm" in confirmation) || confirmation.confirm !== true
  ) {
    return reply(400, "invalid-request");
  }

  const url = Deno.env.get("SUPABASE_URL");
  const publicKey = Deno.env.get("SUPABASE_ANON_KEY");
  const adminKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publicKey || !adminKey) return reply(503, "unavailable");
  const auth = createClient(url, publicKey, clients).auth;
  const [identity, verified] = await Promise.all([auth.getUser(token), auth.getClaims(token)]);
  const user = identity.data.user;
  const claims = verified.data?.claims;
  if (identity.error || verified.error || !user || claims?.sub !== user.id || claims.is_anonymous || claims.client_id) {
    return reply(401, "sign-in-required");
  }
  const now = Math.floor(Date.now() / 1000);
  const recent = Array.isArray(claims.amr) && claims.amr.some((method) =>
    method && typeof method === "object" &&
    permittedMethods.has(method.method) && Number.isFinite(method.timestamp) &&
    method.timestamp >= now - 300 && method.timestamp <= now + 30);
  if (!recent) return reply(403, "reauthenticate");

  const admin = createClient(url, adminKey, clients);
  const { data: activeSession, error: sessionError } = await admin.rpc("active_deletion_session", {
    p_user: user.id, p_session: claims.session_id,
  });
  if (sessionError || activeSession !== true) return reply(403, "reauthenticate");
  const { error } = await admin.auth.admin.deleteUser(user.id);
  return error ? reply(503, "unavailable") : reply(200, "deleted");
});
