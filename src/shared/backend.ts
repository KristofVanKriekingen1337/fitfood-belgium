import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { getServiceUrl, isPublicKey } from "./public-config";

const serviceUrl = getServiceUrl(import.meta.env.VITE_SUPABASE_URL ?? "");
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

export const supabase =
  serviceUrl && isPublicKey(publishableKey)
    ? createClient<Database>(serviceUrl, publishableKey, {
        auth: { flowType: "pkce", detectSessionInUrl: false },
      })
    : null;

export function backend() {
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}

export async function result<T extends { data: unknown; error: unknown }>(
  request: PromiseLike<T>,
): Promise<T["data"]> {
  const response = await request;
  if (response.error) throw response.error;
  return response.data;
}
