import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("an expired email link leads to password sign-in", async ({ page }) => {
  await page.goto("./#error=access_denied&error_code=otp_expired");
  await expect(page.getByRole("alert")).toContainText(
    "If you’ve already confirmed your email, sign in with your password.",
  );
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Forgot password?" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/fitfood\/#\/$/);
});

test("deep links, language and accessibility at the Pages base path", async ({
  page,
}) => {
  await page.goto("./#/register");
  await expect(
    page.getByRole("heading", { name: "Create your account." }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Create your account." }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "Language" }).selectOption("nl");
  await expect(
    page.getByRole("heading", { name: "Maak je account aan." }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  await page.getByRole("link", { name: "Aanmelden" }).click();
  await page.getByRole("link", { name: "Wachtwoord vergeten?" }).focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Stel je wachtwoord opnieuw in." }),
  ).toBeVisible();
  expect(
    await page
      .locator("body")
      .evaluate((body) => body.scrollWidth <= window.innerWidth),
  ).toBe(true);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});
