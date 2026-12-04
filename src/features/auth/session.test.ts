import { beforeEach, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
}));

vi.mock("@/shared/backend", () => ({ supabase: { auth } }));

const session = { user: { id: "fixture-user" } };
const unsubscribe = vi.fn();

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  sessionStorage.clear();
  history.replaceState(null, "", "/?code=fixture-code");
  auth.getSession.mockResolvedValue({ data: { session }, error: null });
  auth.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe } },
  });
});

it("opens password recovery for a Supabase PKCE recovery callback", async () => {
  auth.exchangeCodeForSession.mockImplementation(async () => {
    auth.onAuthStateChange.mock.calls[0]?.[0]("PASSWORD_RECOVERY", session);
    return { data: { session }, error: null };
  });
  const { restoreSession, isRecovering } = await import("./session");
  const restored = await restoreSession();
  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("fixture-code");
  expect(restored.callbackFailed).toBe(false);
  expect(isRecovering(restored.session)).toBe(true);
  expect(window.location.search).toBe("");
  expect(unsubscribe).toHaveBeenCalledOnce();
});

it("does not enter recovery for an ordinary PKCE sign-in", async () => {
  auth.exchangeCodeForSession.mockResolvedValue({
    data: { session },
    error: null,
  });
  const { restoreSession, isRecovering } = await import("./session");
  expect(isRecovering((await restoreSession()).session)).toBe(false);
});
