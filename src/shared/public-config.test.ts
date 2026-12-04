import { expect, it } from "vitest";
import { getServiceUrl, isPublicKey } from "./public-config";

it("accepts only public keys and refuses insecure remote origins", () => {
  const token = (role: string) =>
    "header." + btoa(JSON.stringify({ role })) + ".signature";
  expect(isPublicKey("sb_publishable_test")).toBe(true);
  expect(isPublicKey(token("anon"))).toBe(true);
  expect(isPublicKey(token("service_role"))).toBe(false);
  expect(getServiceUrl("http://127.0.0.1:54321/")).toBe(
    "http://127.0.0.1:54321",
  );
  expect(getServiceUrl("http://example.test/")).toBeNull();
  expect(getServiceUrl("https://example.test/proxy")).toBeNull();
});
