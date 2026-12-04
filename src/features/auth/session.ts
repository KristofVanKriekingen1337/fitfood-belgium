import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/shared/backend";

const recoveryKey = "fitfood-recovery";

export function isRecovering(session: Session | null) {
  return Boolean(
    session && sessionStorage.getItem(recoveryKey) === session.user.id,
  );
}

export function finishRecovery() {
  sessionStorage.removeItem(recoveryKey);
}

export function authEntryUrl() {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}

type Startup = { session: Session | null; callbackFailed: boolean };
let startup: Promise<Startup> | undefined;

export function restoreSession() {
  startup ??= initializeSession();
  return startup;
}

async function initializeSession(): Promise<Startup> {
  if (!supabase) return { session: null, callbackFailed: false };
  const url = new URL(window.location.href);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const code = url.searchParams.get("code");
  const fragment = url.hash.startsWith("#/")
    ? new URLSearchParams()
    : new URLSearchParams(url.hash.slice(1));
  const callbackError =
    url.searchParams.has("error") ||
    url.searchParams.has("error_code") ||
    fragment.has("error") ||
    fragment.has("error_code");
  let callbackFailed = callbackError;
  if (tokenHash || code || callbackError) {
    history.replaceState(history.state, "", url.pathname + "#/");
    try {
      if (tokenHash && (type === "email" || type === "recovery")) {
        const { data, error } = await supabase.auth.verifyOtp({
          type,
          token_hash: tokenHash,
        });
        callbackFailed = Boolean(error || !data.session);
        if (type === "recovery" && data.session) {
          sessionStorage.setItem(recoveryKey, data.session.user.id);
        }
      } else if (code && !callbackError) {
        let recoveryUser: string | undefined;
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((event, session) => {
          if (event === "PASSWORD_RECOVERY" && session) {
            recoveryUser = session.user.id;
          }
        });
        try {
          const { data, error } =
            await supabase.auth.exchangeCodeForSession(code);
          callbackFailed = Boolean(error || !data.session);
          if (
            !callbackFailed &&
            recoveryUser === data.session?.user.id &&
            recoveryUser
          ) {
            sessionStorage.setItem(recoveryKey, recoveryUser);
          }
        } finally {
          subscription.unsubscribe();
        }
      } else {
        callbackFailed = true;
      }
    } catch {
      callbackFailed = true;
    }
  }
  const { data, error } = await supabase.auth.getSession();
  return {
    session: data.session,
    callbackFailed: callbackFailed || Boolean(error),
  };
}
