import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const member = "45000000-0000-4000-8000-000000000001";

test("signs in, navigates the member dashboard and loads a dated diary link", async ({
  page,
  isMobile,
}) => {
  const enc = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const user = {
    id: member,
    email: "member@example.test",
    aud: "authenticated",
    role: "authenticated",
    user_metadata: {},
    app_metadata: {},
    created_at: "2026-01-01T00:00:00Z",
  };
  const accessToken =
    enc({ alg: "HS256", typ: "JWT" }) +
    "." +
    enc({
      sub: member,
      role: "authenticated",
      exp: Math.floor(Date.now() / 1000) + 3600,
    }) +
    ".fixture";
  await page.route("http://127.0.0.1:54321/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          ...headers,
          "access-control-allow-methods": "GET,POST,HEAD,OPTIONS",
        },
      });
      return;
    }
    if (url.pathname === "/auth/v1/token") {
      expect(request.postDataJSON()).toMatchObject({
        email: user.email,
        password: "example-test-password",
      });
      await route.fulfill({
        headers,
        json: {
          user,
          access_token: accessToken,
          refresh_token: "fixture-refresh",
          expires_in: 3600,
          token_type: "bearer",
        },
      });
      return;
    }
    if (url.pathname === "/rest/v1/rpc/get_account") {
      await route.fulfill({
        headers,
        json: [{ status: "active", trainer: false, admin: false }],
      });
      return;
    }
    if (url.pathname === "/rest/v1/profiles") {
      await route.fulfill({
        headers,
        json: {
          user_id: member,
          username: "fixture_member",
          display_name: "Test Athlete",
          avatar: "bolt",
          language: "en",
          timezone: "Europe/Brussels",
          units: "metric",
        },
      });
      return;
    }
    if (request.method() === "HEAD") {
      await route.fulfill({
        status: 200,
        headers: { ...headers, "content-range": "*/0" },
      });
      return;
    }
    await route.fulfill({ headers, json: [] });
  });
  await page.goto("./#/");
  await page.getByLabel("Email address").fill(user.email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("example-test-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome, Test Athlete." }),
  ).toBeVisible();
  await expect(page.getByText("No nutrition logged today.")).toBeVisible();
  if (isMobile) {
    const menu = page.getByRole("button", { name: "Open navigation" });
    await menu.focus();
    await page.keyboard.press("Enter");
    await expect(
      menu.or(page.getByRole("button", { name: "Close" })),
    ).toHaveAttribute("aria-expanded", "true");
  }
  await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("link", { name: "Food diary" })
    .click();
  await expect(page.getByRole("heading", { name: "Food diary" })).toBeVisible();
  await page.goto("./#/diary?date=2026-02-13");
  await expect(page.getByLabel("Diary date")).toHaveValue("2026-02-13");
  await expect(page.getByText("No food logged for this day.")).toBeVisible();
  expect(
    await page
      .locator("body")
      .evaluate((body) => body.scrollWidth <= window.innerWidth),
  ).toBe(true);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
});
