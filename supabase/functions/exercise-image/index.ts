import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import jpeg from "npm:jpeg-js@0.4.4";

Deno.serve(async (request) => {
  const origin = request.headers.get("origin") ?? "";
  const allowed =
    Deno.env.get("FITFOOD_ALLOWED_ORIGINS") ??
    "http://127.0.0.1:5173,http://localhost:5173";
  if (
    !origin ||
    !allowed
      .split(",")
      .map((s) => s.trim())
      .includes(origin)
  )
    return new Response(null, { status: 403 });
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "POST,OPTIONS",
    "access-control-allow-headers":
      "authorization,apikey,content-type,x-client-info",
    "cache-control": "no-store",
    vary: "origin",
  };
  const reject = (status: number) =>
    Response.json({ error: "Image unavailable" }, { status, headers });
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  if (
    request.method !== "POST" ||
    request.headers.get("content-type") !== "image/jpeg"
  )
    return reject(415);
  const size = Number(request.headers.get("content-length"));
  if (!Number.isInteger(size) || size <= 0 || size > 5242880)
    return reject(413);
  const authorization = request.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reject(401);
  const url = Deno.env.get("SUPABASE_URL")!;
  const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const {
    data: { user },
  } = await client.auth.getUser(authorization.slice(7));
  if (!user || user.is_anonymous) return reject(401);
  const { data: account } = await client
    .rpc("get_account")
    .single<{ status: string; trainer: boolean; admin: boolean }>();
  if (account?.status !== "active" || !(account.trainer || account.admin))
    return reject(403);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const bucket = admin.storage.from("exercise-images");
  const folder = "user/" + user.id;
  const listing = await bucket.list(folder, { limit: 100 });
  if (listing.error || listing.data.length >= 100) return reject(429);
  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length !== size || bytes[0] !== 255 || bytes[1] !== 216)
      return reject(400);
    const image = jpeg.decode(bytes, {
      useTArray: true,
      tolerantDecoding: false,
      maxResolutionInMP: 8,
      maxMemoryUsageInMB: 96,
    });
    const encoded = jpeg.encode(image, 92).data;
    if (encoded.length > 5242880) return reject(413);
    const path = folder + "/" + crypto.randomUUID() + ".jpg";
    const { error } = await bucket.upload(path, encoded, {
      contentType: "image/jpeg",
      cacheControl: "3600",
      upsert: false,
    });
    if (error) return reject(503);
    return Response.json({ path }, { headers });
  } catch {
    return reject(400);
  }
});
