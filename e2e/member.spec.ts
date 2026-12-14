import AxeBuilder from "@axe-core/playwright";
import { expect, test as base } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { Relationship } from "../src/features/coaching/api";
import type { GoalSummary } from "../src/features/engagement/api";
import type { FoodInput } from "../src/features/food/model";
import type { Habit } from "../src/features/habits/api";
import type { DiaryDraft } from "../src/features/nutrition/model";
import type { BodyMeasurement } from "../src/features/reporting/api";
import type {
  Exercise,
  Program,
  Template,
  Workout,
  WorkoutDraft,
} from "../src/features/training/model";

const member = "45000000-0000-4000-8000-000000000001";
const test = base.extend<{
  admin: boolean;
  trainer: boolean;
  language: "en" | "nl";
  diaryTheme: string | undefined;
}>({
  admin: [false, { option: true }],
  trainer: [false, { option: true }],
  language: ["en", { option: true }],
  diaryTheme: [undefined, { option: true }],
});

test.beforeEach(async ({ page, admin, trainer, language, diaryTheme }) => {
  const enc = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const user = {
    id: member,
    email: "member@example.test",
    aud: "authenticated",
    role: "authenticated",
    user_metadata: { diary_theme: diaryTheme },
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
          "access-control-allow-methods":
            "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS",
        },
      });
      return;
    }
    if (url.pathname === "/auth/v1/user") {
      if (request.method() === "PUT") {
        expect(request.headers().authorization).toBe(`Bearer ${accessToken}`);
        const { data } = request.postDataJSON();
        expect(data.diary_theme).toMatch(/^(basic|fancy)$/);
        user.user_metadata.diary_theme = data.diary_theme;
      }
      await route.fulfill({ headers, json: user });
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
        json: [{ status: "active", trainer, admin }],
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
          language,
          timezone: "Europe/Brussels",
          units: "metric",
          hidden_menu_items: [],
        },
      });
      return;
    }
    if (url.pathname === "/rest/v1/trainee_coaching_info") {
      await route.fulfill({ headers, json: null });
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
    page.getByRole("heading", {
      name:
        language === "nl" ? "Welkom, Test Athlete." : "Welcome, Test Athlete.",
    }),
  ).toBeVisible();
});

test("shares private coaching info and a dated YouTube thread with a selected trainer", async ({
  page,
  browserName,
}) => {
  const trainerId = "45000000-0000-4000-8000-000000000022";
  const relationId = "45000000-0000-4000-8000-000000000023";
  const otherRelation = "45000000-0000-4000-8000-000000000024";
  const videoId = "45000000-0000-4000-8000-000000000026";
  let info: { owner_id: string; allergies: string; notes: string } | null =
    null;
  let shared = false;
  const messages = [
    {
      id: 1,
      author_id: trainerId,
      body: "How was your session?",
      created_at: "2026-03-05T12:00:00Z",
      read_at: null as string | null,
      coaching_videos: [] as {
        id: string;
        youtube_id: string;
        title: string;
      }[],
    },
  ];
  const videos: object[] = [];
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Player" }),
  );
  await page.route("https://i.ytimg.com/**", (route) =>
    route.fulfill({ status: 404 }),
  );
  const replies: object[] = [];
  await page.route(
    /127\.0\.0\.1:54321\/rest\/v1\/(?:rpc\/(?:coaching_connections|send_coaching_message|read_coaching_messages|unread_coaching_messages)|coaching_messages|trainee_coaching_info(?:_shares)?|coaching_video(?:s|_comments)|notifications)(?:\?|$)/,
    async (route) => {
      const request = route.request();
      const { pathname: path, searchParams } = new URL(request.url());
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
      };
      if (request.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      if (request.method() === "HEAD") return route.fallback();
      let data: unknown;
      if (path.endsWith("coaching_connections")) {
        data = [
          {
            id: relationId,
            trainee_id: member,
            trainer_id: trainerId,
            status: "accepted",
            username: "coach_river",
            display_name: "Coach River",
            avatar: "bolt",
          },
          {
            id: otherRelation,
            trainee_id: member,
            trainer_id: "45000000-0000-4000-8000-000000000025",
            status: "accepted",
            username: "coach_sky",
            display_name: "Coach Sky",
            avatar: "bolt",
          },
        ];
      } else if (path.endsWith("trainee_coaching_info")) {
        if (request.method() === "POST") info = request.postDataJSON();
        data = info;
      } else if (path.endsWith("trainee_coaching_info_shares")) {
        if (request.method() === "POST") {
          expect(request.postDataJSON()).toEqual({
            relationship_id: relationId,
          });
          shared = true;
        } else if (request.method() === "DELETE") {
          shared = false;
        }
        data = shared ? [{ relationship_id: relationId }] : [];
      } else if (path.endsWith("unread_coaching_messages")) {
        data = messages[0]?.read_at
          ? []
          : [{ relationship_id: relationId, unread: 1 }];
      } else if (path.endsWith("read_coaching_messages")) {
        expect(request.postDataJSON()).toEqual({
          p_relation: relationId,
          p_ids: [1],
        });
        messages[0]!.read_at = "2026-03-05T12:01:00Z";
        data = null;
      } else if (path.endsWith("coaching_messages")) {
        data =
          searchParams.get("relationship_id") === "eq." + relationId
            ? [...messages].reverse()
            : [];
      } else if (path.endsWith("send_coaching_message")) {
        const input = request.postDataJSON();
        expect(input.p_relation).toBe(relationId);
        expect(input.p_client).toBeTruthy();
        if (input.p_recorded) {
          expect(input).toMatchObject({
            p_videos: ["abcdefghijk"],
            p_recorded: "2026-03-04",
            p_title: "Squat check",
          });
          videos.push({
            id: videoId,
            relationship_id: relationId,
            youtube_id: input.p_videos[0],
            recorded_on: input.p_recorded,
            caption: input.p_body,
            title: input.p_title,
            created_at: "2026-03-05T12:00:00Z",
            trainer_relationships: { trainee_id: member, status: "accepted" },
          });
          replies.push({
            id: "reply-1",
            video_id: videoId,
            author_id: trainerId,
            body: "Try slowing down",
            created_at: "2026-03-05T12:10:00Z",
          });
        } else {
          expect(input.p_videos).toEqual(["123456789ab"]);
          messages.push({
            id: 2,
            author_id: member,
            body: input.p_body,
            read_at: null,
            created_at: "2026-03-05T12:03:00Z",
            coaching_videos: [
              { id: videoId, youtube_id: "123456789ab", title: "Deadlift" },
            ],
          });
        }
        data = 2;
      } else if (path.endsWith("coaching_videos")) {
        data = videos;
      } else if (path.endsWith("notifications")) {
        data = videos.length
          ? [
              {
                id: "notice-1",
                owner_id: member,
                event: "coaching_video_replied",
                coaching_video_id: videoId,
                coaching_videos: {
                  relationship_id: relationId,
                  trainer_relationships: { trainee_id: member },
                },
                read_at: null,
                created_at: "2026-03-05T12:10:00Z",
              },
            ]
          : [];
      } else {
        if (request.method() === "POST") {
          expect(request.postDataJSON()).toEqual({
            video_id: videoId,
            body: "I will try that",
          });
          replies.unshift({
            ...request.postDataJSON(),
            id: "reply-2",
            author_id: member,
            created_at: "2026-03-05T12:20:00Z",
          });
        }
        data = replies;
      }
      await route.fulfill({ headers, json: data });
    },
  );
  await page.goto("./#/coaching");
  await expect(page.getByRole("button", { name: "My Coach" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("How was your session?")).toBeVisible();
  await expect.poll(() => messages[0]?.read_at).toBeTruthy();
  const choose = page.getByLabel("Choose a connected trainer");
  await choose.selectOption(otherRelation);
  await expect(page.getByText("How was your session?")).toHaveCount(0);
  await choose.selectOption(relationId);
  const composer = page.getByLabel("Write a message or paste a YouTube link");
  await composer.fill("Deadlift https://youtu.be/123456789ab");
  await composer.press("Enter");
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/123456789ab",
  );
  await expect(page.getByText("No training plan assigned yet.")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByText("My coaching info", { exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Allergies and intolerances").fill("Sesame");
  await page
    .getByLabel("Other things my trainer should know")
    .fill("Short sessions work best");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.getByText("Coaching info saved.")).toBeVisible();
  expect(shared).toBe(false);
  await page
    .getByRole("button", { name: /share coaching info · Coach River/i })
    .click();
  await expect(
    page.getByRole("button", {
      name: /stop sharing coaching info · Coach River/i,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /share coaching info · Coach Sky/i }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /stop sharing coaching info · Coach River/i })
    .click();
  await expect(
    page.getByRole("button", { name: /share coaching info · Coach River/i }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Share a video" }).click();
  await expect(page.getByLabel("Trainer", { exact: true })).toHaveValue(
    relationId,
  );
  await page.getByRole("button", { name: "Shared Videos" }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add video" }).click();
  await page.getByLabel("Trainer", { exact: true }).selectOption(relationId);
  await page
    .getByLabel("YouTube link")
    .fill("https://youtu.be/abcdefghijk?si=example");
  await page.getByLabel("Recording date").fill("2026-03-04");
  await page.getByLabel("Video title (optional)").fill("Squat check");
  await page
    .getByLabel("Opening comment (optional)")
    .fill("Check my squat depth");
  await page.getByRole("button", { name: "Share video" }).click();
  await expect(page.getByText("Shared with Coach River")).toBeVisible();
  await page.getByRole("button", { name: "Open conversation" }).click();
  await expect(page.getByText("Try slowing down")).toBeVisible();
  await page.getByLabel("Write a reply").fill("I will try that");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("I will try that")).toBeVisible();
  // Axe evaluation crashes Firefox in CI on this screen. The workflow still runs there.
  if (browserName !== "firefox") {
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  await page.getByRole("button", { name: /Play video/ }).click();
  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
  );
  const youtube = page.getByRole("link", { name: /Watch on YouTube/ });
  await expect(youtube).toHaveAttribute(
    "href",
    "https://www.youtube.com/watch?v=abcdefghijk",
  );
  await expect(youtube).toHaveAttribute("target", "_blank");
  await page.goto("./#/notifications");
  await page
    .getByRole("link", {
      name: "You received a reply to a video conversation.",
    })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/coaching\\?view=videos&video=${videoId}$`),
  );
  await expect(page.getByText("Try slowing down")).toBeVisible();
  await expect(
    page.getByRole("article").filter({ hasText: "Check my squat depth" }),
  ).toBeFocused();
  await expect(page.locator('a[href="#/my-trainees"]')).toHaveCount(0);
  await page.goto("./#/my-trainees");
  await expect(page.getByText("Page not found")).toBeVisible();
});

test("signs in, navigates the member dashboard and loads a dated diary link", async ({
  page,
  isMobile,
}) => {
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
  await expect(page.getByRole("button", { name: "Felt sick" })).toBeVisible();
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

test("saves the shared theme for Food Diary and Daily Habits", async ({
  page,
}) => {
  let failSave = true;
  await page.route("**/auth/v1/user", async (route) => {
    if (route.request().method() !== "PUT" || !failSave)
      return route.fallback();
    failSave = false;
    await route.fulfill({
      status: 422,
      headers: { "access-control-allow-origin": "*" },
      json: { msg: "Fixture save error" },
    });
  });
  await page.goto("./#/profile");
  await page.getByRole("tab", { name: "Appearance" }).click();
  const form = page.getByRole("form", { name: "Appearance" });
  const theme = form.getByLabel("Theme", { exact: true });
  const save = form.getByRole("button", { name: "Save theme" });
  await expect(theme).toHaveValue("basic");
  await expect(save).toBeDisabled();
  await theme.selectOption("fancy");
  await save.click();
  await expect(form.getByRole("alert")).toBeVisible();
  await expect(theme).toHaveValue("fancy");
  await save.focus();
  await page.keyboard.press("Enter");
  await expect(form.getByRole("status")).toHaveText("Theme saved.");
  await expect(page.locator("html")).toHaveCSS(
    "background-image",
    /radial-gradient/,
  );

  await page.goto("./#/diary?date=2026-02-13");
  await expect(page.getByRole("heading", { name: "Macros" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Macros" })).toBeVisible();
  await expect(page.getByLabel("Diary date")).toHaveValue("2026-02-13");
  await page.goto("./#/habits");
  await expect(
    page.getByRole("heading", { name: "Today’s progress" }),
  ).toBeVisible();
  await page.goto("./#/profile?tab=appearance");
  await expect(theme).toHaveValue("fancy");
  await theme.selectOption("basic");
  await save.click();
  await expect(form.getByRole("status")).toHaveText("Theme saved.");
  await expect(page.locator("html")).toHaveCSS("background-image", "none");
  await page.goto("./#/diary?date=2026-02-13");
  await expect(
    page.getByRole("heading", { name: "Daily nutrition" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Macros" })).toHaveCount(0);
  await page.goto("./#/habits");
  await expect(
    page.getByRole("heading", { name: "Daily habits" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Today’s progress" }),
  ).toHaveCount(0);
});

test.describe("Fancy Profile", () => {
  test.use({ diaryTheme: "fancy" });

  test("organizes settings in keyboard-accessible tabs with privacy exports", async ({
    page,
  }) => {
    const headers = { "access-control-allow-origin": "*" };
    await page.route(
      /127\.0\.0\.1:54321\/rest\/v1\/rpc\/(?:my_account_activity|export_my_data)$/,
      async (route) => {
        if (route.request().method() === "OPTIONS") return route.fallback();
        const json = route.request().url().endsWith("/my_account_activity")
          ? [
              {
                id: "fixture-activity",
                action: "coaching_requested",
                created_at: "2026-03-05T12:00:00Z",
              },
            ]
          : { diary: [] };
        return route.fulfill({ headers, json });
      },
    );
    await page.goto("./#/profile");
    const tabs = page.getByRole("tablist", { name: "Profile sections" });
    const profile = tabs.getByRole("tab", { name: "Profile", exact: true });
    const appearance = tabs.getByRole("tab", {
      name: "Appearance",
      exact: true,
    });
    const privacy = tabs.getByRole("tab", {
      name: "Data and privacy",
      exact: true,
    });
    await expect(tabs.getByRole("tab")).toHaveCount(3);
    await expect(profile).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("html")).toHaveCSS(
      "background-image",
      /radial-gradient/,
    );
    await expect(
      page.locator('#app-navigation a[href="#/privacy"]'),
    ).toHaveCount(0);
    await page.getByLabel("Display name").fill("Unsaved Athlete");
    await profile.focus();
    await page.keyboard.press("ArrowRight");
    await expect(appearance).toBeFocused();
    await expect(appearance).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("form", { name: "Menu visibility" }),
    ).toBeVisible();
    await expect(page.getByLabel("Display name")).toBeHidden();
    await page.keyboard.press("Home");
    await expect(page.getByLabel("Display name")).toHaveValue(
      "Unsaved Athlete",
    );
    await page.keyboard.press("End");
    await expect(privacy).toBeFocused();
    await expect(page).toHaveURL(/#\/profile\?tab=privacy$/);
    await expect(
      page.getByText("Coaching requested", { exact: true }),
    ).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download JSON" }).click();
    expect((await download).suggestedFilename()).toBe("fitfood-export.json");
    await expect(
      page.getByRole("button", { name: "Download diary CSV" }),
    ).toBeVisible();
    await page.reload();
    await expect(privacy).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("heading", { name: "Download your data" }),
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
});

test.describe("Fancy diary dashboard", () => {
  test.use({ diaryTheme: "fancy" });

  test("extends the background across the viewport and navigation", async ({
    page,
    isMobile,
  }) => {
    if (!isMobile) await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("./#/diary?date=2026-02-13");
    await expect(page.getByRole("heading", { name: "Macros" })).toBeVisible();
    const canvas = page.locator("html");
    const main = page.getByRole("main");
    const sidebar = page.getByRole("complementary");

    await expect(canvas).toHaveCSS("background-image", /radial-gradient/);
    await expect(main).toHaveCSS("background-image", "none");
    if (isMobile) {
      await expect(page.getByRole("banner")).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)",
      );
      await page.getByRole("button", { name: "Open navigation" }).click();
    }
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(await canvas.evaluate((root) => root.scrollWidth)).toBe(
      await page.evaluate(() => window.innerWidth),
    );

    await page
      .getByRole("navigation", { name: "Workspace" })
      .getByRole("link", { name: "Overview", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Overview", exact: true }),
    ).toBeVisible();
    await expect(canvas).toHaveCSS("background-image", /radial-gradient/);

    await page.goto("./#/workouts");
    await expect(
      page.getByRole("heading", { name: "Workout history" }),
    ).toBeVisible();
    await expect(canvas).toHaveCSS("background-image", "none");
  });

  test("shows consumed progress, opens logging shortcuts and fits the viewport", async ({
    page,
  }) => {
    const values = {
      kcal: 400,
      protein: 25,
      carbs: 50,
      fat: 10,
      saturated: 2,
      unsaturated: 8,
    };
    const entry = {
      id: "fixture-consumed",
      title: "Lentil bowl",
      logged_time: "12:00",
      status: "consumed",
      origin: "custom",
      unit: "portion",
      quantity: 2,
      values_per_unit: values,
    };
    const targets = {
      kcal: 2000,
      protein: 100,
      carbs: 200,
      fat: 75,
      water: 2000,
      saturated: 20,
      unsaturated: null,
    };
    const water = [{ id: "fixture-water", millilitres: 500 }];
    await page.route(
      /127\.0\.0\.1:54321\/rest\/v1\/(nutrition_targets|diary_entries|water_entries)(?:\?|$)/,
      async (route) => {
        const request = route.request();
        if (request.method() === "OPTIONS") return route.fallback();
        const path = new URL(request.url()).pathname;
        const headers = { "access-control-allow-origin": "*" };
        if (path.endsWith("nutrition_targets")) {
          return route.fulfill({ headers, json: { targets } });
        }
        if (path.endsWith("diary_entries")) {
          return route.fulfill({
            headers,
            json: [
              entry,
              {
                ...entry,
                id: "fixture-planned",
                title: "Tomorrow’s oats",
                status: "planned",
              },
            ],
          });
        }
        if (request.method() === "POST") {
          expect(request.postDataJSON()).toEqual({
            logged_on: "2026-02-13",
            millilitres: 250,
          });
          water.push({ id: "fixture-water-added", millilitres: 250 });
          return route.fulfill({ headers, status: 201 });
        }
        return route.fulfill({ headers, json: water });
      },
    );
    await page.goto("./#/diary?date=2026-02-13");
    const nutrition = page.getByRole("region", { name: "Daily nutrition" });
    await expect(
      nutrition.getByText("800 kcal", { exact: true }),
    ).toBeVisible();
    expect(
      await nutrition
        .locator("h3")
        .evaluateAll((headings) =>
          headings.every(
            (heading) => heading.scrollWidth <= heading.clientWidth,
          ),
        ),
    ).toBe(true);
    await expect(
      nutrition.getByRole("progressbar", { name: "Protein" }),
    ).toHaveAttribute("value", "50");
    await expect(
      page
        .getByRole("article")
        .filter({ hasText: "Lentil bowl" })
        .getByText("800 kcal"),
    ).toBeVisible();
    await expect(page.getByText("Tomorrow’s oats")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Daily targets", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: "Water" }),
    ).toHaveAttribute("value", "500");
    await page.getByRole("button", { name: "+ 250 ml", exact: true }).click();
    await expect(
      page.getByRole("progressbar", { name: "Water" }),
    ).toHaveAttribute("value", "750");
    await page.getByText("Manage water entries", { exact: true }).click();
    await expect(
      page.getByLabel("Water amount (ml)", { exact: true }),
    ).toBeVisible();
    await page.getByText("Manage water entries", { exact: true }).click();

    for (const [label, origin] of [
      ["Log a meal", "meal"],
      ["Log a one-time entry", "custom"],
    ] as const) {
      const shortcut = page.getByRole("button", { name: label, exact: true });
      await shortcut.focus();
      await page.keyboard.press("Enter");
      await expect(
        page.getByRole("heading", { name: "Log food", exact: true }),
      ).toBeFocused();
      await expect(page.getByLabel("Entry type")).toHaveValue(origin);
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(shortcut).toBeFocused();
    }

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
});

test.describe("Dutch diary preferences", () => {
  test.use({ language: "nl", diaryTheme: "invalid" });

  test("falls back to Basic and offers both theme names in Dutch", async ({
    page,
  }) => {
    await page.goto("./#/profile?tab=appearance");
    const theme = page.getByLabel("Thema", { exact: true });
    await expect(theme).toHaveValue("basic");
    await expect(theme.getByRole("option", { name: "Basisthema" })).toHaveCount(
      1,
    );
    await expect(
      theme.getByRole("option", { name: "Uitgebreid thema" }),
    ).toHaveCount(1);
    await page.goto("./#/diary");
    await expect(
      page.getByRole("heading", { name: "Dagelijkse voeding" }),
    ).toBeVisible();
  });
});

for (const theme of ["basic", "fancy"] as const) {
  test.describe(`${theme} Daily Habits`, () => {
    test.use({ diaryTheme: theme });
    test("checks, adds, edits and removes habits while keeping completion dates separate", async ({
      page,
    }) => {
      await exerciseDailyHabits(page, theme);
    });
  });
}

async function exerciseDailyHabits(page: Page, theme: "basic" | "fancy") {
  const today = "2026-03-05";
  const yesterday = "2026-03-04";
  const water = "45000000-0000-4000-8000-000000000230";
  const walk = "45000000-0000-4000-8000-000000000231";
  const makeHabit = (id: string, name: string, position: number): Habit => ({
    id,
    name,
    position,
    owner_id: member,
    category: null,
    created_at: "2026-02-01T10:00:00Z",
  });
  let habits: Habit[] = [
    { ...makeHabit(water, "Drink 2 L of water", 0), category: "hydration" },
    { ...makeHabit(walk, "Walk completed", 1), category: "Legacy category" },
  ];
  const checked = new Map<string, Set<string>>([[today, new Set([water])]]);
  await page.clock.setFixedTime(new Date(today + "T12:00:00Z"));
  await page.route(
    /127\.0\.0\.1:54321\/rest\/v1\/(?:habits|habit_completions|habit_templates|rpc\/habit_streaks|rpc\/save_habit|rpc\/move_habit)(?:\?|$)/,
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = { "access-control-allow-origin": "*" };
      if (request.method() === "OPTIONS") return route.fallback();
      let data: unknown;
      switch (url.pathname.split("/").at(-1)) {
        case "habits":
          if (request.method() === "DELETE") {
            expect(url.searchParams.get("id")).toBe(`eq.${walk}`);
            habits = habits.filter((item) => item.id !== walk);
            for (const dates of checked.values()) dates.delete(walk);
            return route.fulfill({ headers, status: 204 });
          }
          data = habits;
          break;
        case "habit_completions": {
          const date = url.searchParams.get("completed_on")?.slice(3) ?? "";
          if (request.method() === "POST") {
            expect(request.postDataJSON()).toEqual({
              habit_id: walk,
              completed_on: today,
            });
            checked.get(today)?.add(walk);
            return route.fulfill({ headers, status: 201 });
          }
          if (request.method() === "DELETE") {
            expect(date).toBe(today);
            expect(url.searchParams.get("habit_id")).toBe(`eq.${walk}`);
            checked.get(today)?.delete(walk);
            return route.fulfill({ headers, status: 204 });
          }
          data = [...(checked.get(date) ?? [])].map((id) => ({ habit_id: id }));
          break;
        }
        case "habit_templates":
          data = [
            {
              id: "stretch",
              name_en: "Stretching completed",
              name_nl: "Stretching afgerond",
              category: "recovery",
            },
          ];
          break;
        case "habit_streaks":
          expect(request.postDataJSON()).toEqual({ p_day: today });
          data = habits.map(({ id }) => ({
            habit_id: id,
            current_streak:
              id === water ? 3 : Number(checked.get(today)?.has(id)),
            longest_streak: id === water ? 12 : 1,
          }));
          break;
        case "save_habit": {
          const { p_id, p_name, p_category } = request.postDataJSON();
          if (p_id) {
            expect(p_id).toBe(walk);
            expect(p_category).toBe("Legacy category");
            habits = habits.map((habit) =>
              habit.id === p_id
                ? { ...habit, name: p_name, category: p_category }
                : habit,
            );
            data = p_id;
          } else {
            expect(["Stretching completed", "Read a book"]).toContain(p_name);
            expect(p_category).toBe("");
            const habit = makeHabit(
              p_name === "Stretching completed"
                ? "45000000-0000-4000-8000-000000000232"
                : "45000000-0000-4000-8000-000000000233",
              p_name,
              habits.length,
            );
            habits.push(habit);
            data = habit.id;
          }
          break;
        }
        case "move_habit":
          expect(request.postDataJSON()).toEqual({
            p_id: walk,
            p_forward: false,
          });
          habits = [...habits.slice(0, 2).reverse(), ...habits.slice(2)];
          data = null;
          break;
      }
      return route.fulfill({ headers, json: data });
    },
  );
  await page.goto("./#/habits");
  const fancy = theme === "fancy";
  const progress = page.getByRole("progressbar", { name: "Habit completion" });
  const walkCheck = page.getByRole("checkbox", {
    name: "Mark Walk completed complete",
  });
  const waterCheck = page.getByRole("checkbox", {
    name: "Mark Drink 2 L of water complete",
  });
  const date = page.getByLabel(fancy ? "Habit date" : "Diary date", {
    exact: true,
  });
  await expect(waterCheck).toBeChecked();
  await expect(page.getByText("Legacy category", { exact: true })).toHaveCount(
    0,
  );
  if (fancy) {
    await expect(progress).toHaveAttribute("value", "1");
    await expect(progress).toHaveAttribute("max", "2");
    await expect(page.getByText("50%", { exact: true })).toBeVisible();
    await expect(page.getByText("12 days", { exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveCSS(
      "background-image",
      /radial-gradient/,
    );
    expect(
      await page
        .locator("body")
        .evaluate((body) => body.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
    const add = page.getByRole("button", { name: "Add habit", exact: true });
    await add.focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Add habit" }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(add).toBeFocused();
  } else {
    await expect(progress).toHaveCount(0);
    await expect(page.locator("html")).toHaveCSS("background-image", "none");
  }
  await walkCheck.focus();
  await page.keyboard.press("Space");
  await expect(walkCheck).toBeChecked();
  if (fancy) {
    await expect(progress).toHaveAttribute("value", "2");
    await page.getByRole("button", { name: "Previous", exact: true }).click();
  } else {
    await date.fill(yesterday);
  }
  await expect(date).toHaveValue(yesterday);
  await expect(walkCheck).not.toBeChecked();
  await expect(waterCheck).not.toBeChecked();
  if (fancy) {
    await expect(
      page.getByRole("heading", { name: "Progress for this date" }),
    ).toBeVisible();
    await expect(progress).toHaveAttribute("value", "0");
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Next", exact: true }),
    ).toBeDisabled();
  } else {
    await page.getByRole("button", { name: "Today", exact: true }).click();
  }
  await expect(walkCheck).toBeChecked();
  await walkCheck.click();
  await expect(walkCheck).not.toBeChecked();

  const suggestion = page.getByRole("button", {
    name: fancy ? "Add Stretching completed" : "Stretching completed",
    exact: true,
  });
  await suggestion.click();
  await expect(
    page.getByRole("checkbox", { name: "Mark Stretching completed complete" }),
  ).toBeVisible();
  await expect(suggestion).toBeDisabled();
  if (fancy) await expect(progress).toHaveAttribute("max", "3");

  const row = page.getByRole("article").filter({ has: walkCheck });
  if (fancy) {
    await row.locator("summary").focus();
    await page.keyboard.press("Enter");
  }
  await row.getByRole("button", { name: "Move Walk completed up" }).click();
  await expect(page.getByRole("article").first()).toContainText(
    "Walk completed",
  );
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  if (fancy)
    await expect(
      page.getByRole("heading", { name: "Edit habit" }),
    ).toBeFocused();
  const editForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Edit habit", exact: true }),
  });
  await expect(editForm.getByRole("textbox")).toHaveCount(1);
  await editForm.getByLabel("Habit name").fill("Take a walk");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  const edited = page.getByRole("article").filter({ hasText: "Take a walk" });
  await expect(edited).toBeVisible();
  await edited.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    edited.getByText("Delete this habit and its completion history?"),
  ).toBeVisible();
  await edited.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(edited).toHaveCount(0);

  await page.getByRole("button", { name: "Add habit", exact: true }).click();
  const addForm = page.locator("form").filter({
    has: page.getByRole("heading", { name: "Add habit", exact: true }),
  });
  const name = addForm.getByLabel("Habit name");
  const save = addForm.getByRole("button", {
    name: "Save changes",
    exact: true,
  });
  await expect(addForm.getByRole("textbox")).toHaveCount(1);
  await name.fill("   ");
  await save.click();
  await expect(addForm.getByText("Enter a habit name.")).toBeVisible();
  await name.fill("  Read a book  ");
  await save.click();
  await expect(
    page.getByRole("checkbox", { name: "Mark Read a book complete" }),
  ).toBeVisible();
}

test.describe("exercise catalog permissions", () => {
  test.beforeEach(async ({ page }) => {
    const legacy: Exercise = {
      id: "45000000-0000-4000-8000-000000000081",
      owner_id: member,
      name_en: "Personal squat",
      primary_muscles: ["abdominals"],
      secondary_muscles: ["shoulders"],
      category: "strength",
      fields: ["reps"],
      rest_seconds: 90,
      muscle_groups: [],
      equipment: [],
      instructions: ["Keep your balance."],
      archived_at: null,
      created_at: "2026-01-01T00:00:00Z",
    };
    await page.route("**/rest/v1/exercises?**", (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: [legacy],
      }),
    );
    await page.goto("./#/exercises");
  });

  test("keeps exercise definitions read-only for members", async ({ page }) => {
    await expect(
      page.getByRole("button", { name: "Create exercise" }),
    ).toHaveCount(0);
    const exercise = page.getByRole("link", { name: /Personal squat/ });
    await exercise.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Keep your balance.")).toBeVisible();
    for (const group of ["primary_muscles", "secondary_muscles"]) {
      const gap = await page
        .locator("." + group)
        .evaluate(
          (node) =>
            node.querySelector("ul")!.getBoundingClientRect().top -
            node.querySelector("h3")!.getBoundingClientRect().bottom,
        );
      expect(gap).toBeGreaterThanOrEqual(7);
    }
    for (const name of ["Edit", "Archive", "Restore original text"]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
        0,
      );
    }
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  });

  test("combines filters and clears the results view", async ({ page }) => {
    await page.getByText("Filters and sorting").click();
    for (const label of ["Review status", "Missing", "Source"])
      await expect(page.getByLabel(label, { exact: true })).toHaveCount(0);
    await page.getByLabel("Difficulty").selectOption("expert");
    await page.getByLabel("Primary muscles").selectOption("chest");
    await page.getByLabel("Sort by").selectOption("desc");
    await expect(page).toHaveURL(
      /level=expert.*primary_muscles=chest.*sort=desc/,
    );
    await page.getByRole("button", { name: "List", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Grid", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page).toHaveURL(/#\/exercises$/);
  });
  test("opens and enlarges the ordered static gallery", async ({ page }) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "POST,GET,OPTIONS",
    };
    await page.route("**/storage/v1/object/sign/**", (route) =>
      route.fulfill({
        headers,
        json: {
          signedURL: "/object/sign/exercise-images/test.jpg?token=fixture",
        },
      }),
    );
    await page.route("**/storage/v1/object/sign/**?token=fixture", (route) =>
      route.fulfill({
        headers,
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        ),
      }),
    );
    await page.route("**/rest/v1/exercises?**", (route) =>
      route.fulfill({
        headers,
        json: [
          {
            id: "45000000-0000-4000-8000-000000000081",
            owner_id: member,
            name_en: "Personal squat",
            category: "strength",
            images: ["Squat/0.jpg", "Squat/1.jpg"],
            muscle_groups: [],
            equipment: [],
            fields: ["reps"],
            instructions: [],
            rest_seconds: 90,
          },
        ],
      }),
    );
    await page.getByRole("link", { name: /Personal squat/ }).click();
    await expect(page.getByAltText("Personal squat · 1").first()).toBeVisible();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByAltText("Personal squat · 2").first()).toBeVisible();
    await page.getByRole("button", { name: "Enlarge image" }).click();
    await expect(page.getByRole("dialog").getByRole("img")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("video")).toHaveCount(0);
  });
  test.describe("Dutch trainee", () => {
    test.use({ language: "nl" });

    test("keeps exercise content English in Dutch", async ({ page }) => {
      await expect(
        page.getByRole("link", { name: /Personal squat/ }),
      ).toBeVisible();
    });
  });

  for (const role of ["trainer", "admin"] as const) {
    test.describe(role, () => {
      test.use({ [role]: true });

      test("restores original exercise text after confirmation", async ({
        page,
      }) => {
        await page.route("**/rpc/save_exercise", (route) =>
          route.fulfill({
            headers: {
              "access-control-allow-origin": "*",
              "access-control-allow-headers": "*",
            },
            json: "45000000-0000-4000-8000-000000000081",
          }),
        );
        await page.getByRole("link", { name: /Personal squat/ }).click();
        page.once("dialog", (dialog) => dialog.accept());
        const saved = page.waitForRequest(
          (r) =>
            r.method() === "POST" && r.url().endsWith("/rpc/save_exercise"),
        );
        await page
          .getByRole("button", { name: "Restore original text" })
          .click();
        expect((await saved).postDataJSON().p_data).toEqual({
          restore_text: true,
        });
        await expect(page.getByText("Original text restored.")).toBeVisible();
      });
      test("offers create, edit and archive controls", async ({ page }) => {
        await page.getByRole("button", { name: "Create exercise" }).click();
        await expect(
          page.getByRole("checkbox", { name: "Add to the global catalog" }),
        ).toBeVisible();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await page.getByRole("link", { name: /Personal squat/ }).click();
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        await expect(
          page.getByRole("heading", { name: "Edit exercise" }),
        ).toBeVisible();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await page
          .getByRole("button", { name: "Archive", exact: true })
          .click();
        await expect(page.getByText("Archive this item?")).toBeVisible();
      });
    });
  }

  test.describe("Fancy trainer", () => {
    test.use({ trainer: true, diaryTheme: "fancy" });

    test("keeps trainer actions on the themed exercise detail", async ({
      page,
    }) => {
      await page.getByRole("link", { name: /Personal squat/ }).click();
      await expect(
        page.getByRole("heading", { name: "Personal squat", level: 1 }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "Edit exercise" }),
      ).toBeFocused();
      await expect(page.getByLabel("Exercise name")).toHaveValue(
        "Personal squat",
      );
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await page.getByRole("button", { name: "Archive", exact: true }).click();
      await expect(page.getByText("Archive this item?")).toBeVisible();
    });
  });
});

test.describe("Fancy exercise catalog", () => {
  test.use({ diaryTheme: "fancy" });

  test("opens shareable exercise details and passes an exercise to the program builder", async ({
    page,
  }) => {
    const pullUp: Exercise = {
      id: "45000000-0000-4000-8000-000000000280",
      owner_id: null,
      name_en: "Pull-up",
      category: "calisthenics",
      fields: ["reps"],
      rest_seconds: 90,
      muscle_groups: ["back", "biceps"],
      equipment: ["pullup-bar"],
      instructions: ["Grip the bar.\nPull up in a controlled motion."],
      archived_at: null,
      created_at: "2026-03-05T12:00:00Z",
    };
    const assisted = {
      ...pullUp,
      id: "45000000-0000-4000-8000-000000000281",
      name_en: "Assisted pull-up",
      instructions: [],
      equipment: ["machine"],
    };
    const unavailable = "45000000-0000-4000-8000-000000000282";
    await page.route("**/rest/v1/exercises?**", async (route) => {
      const { searchParams } = new URL(route.request().url());
      const requested = searchParams.get("id");
      const headers = { "access-control-allow-origin": "*" };
      if (requested?.startsWith("eq.")) {
        expect(searchParams.get("archived_at")).toBe("is.null");
        return route.fulfill({
          headers,
          json: [pullUp, assisted].filter(
            (exercise) => requested === "eq." + exercise.id,
          ),
        });
      }
      if (requested?.startsWith("neq.")) {
        expect(searchParams.get("category")).toBe("eq.calisthenics");
        return route.fulfill({
          headers,
          json: [pullUp, assisted].filter(
            (exercise) => requested !== "neq." + exercise.id,
          ),
        });
      }
      return route.fulfill({ headers, json: [pullUp, assisted] });
    });
    await page.goto("./#/exercises");
    const search = page.getByLabel("Search exercises");
    await expect(page.locator("html")).toHaveCSS(
      "background-image",
      /radial-gradient/,
    );
    await search.fill("pull");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/#\/exercises\?q=pull$/);
    await page.getByRole("link", { name: /^Pull-up/ }).click();
    await expect(
      page.getByRole("heading", { name: "Pull-up", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Target muscles" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Equipment" }),
    ).toBeVisible();
    await expect(
      page.getByText("Pull up in a controlled motion.", { exact: false }),
    ).toBeVisible();
    await expect(page.getByText("Repetitions", { exact: true })).toBeVisible();
    for (const name of ["Edit", "Archive"]) {
      await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
        0,
      );
    }
    expect(
      await page
        .locator("body")
        .evaluate((body) => body.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await page.getByRole("link", { name: /^Assisted pull-up/ }).click();
    await expect(
      page.getByRole("heading", { name: "Assisted pull-up", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Instructions" }),
    ).toHaveCount(0);
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Assisted pull-up", level: 1 }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Back to exercises" }).click();
    await expect(search).toHaveValue("pull");
    await page.getByRole("link", { name: /^Pull-up/ }).click();
    await page.getByRole("link", { name: "Add to program" }).click();
    await expect(
      page.getByText("Create or edit a program to add Pull-up."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Create program" }).click();
    await page
      .getByRole("button", { name: "Add suggested exercise · Pull-up" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Pull-up", exact: true }),
    ).toBeVisible();
    await page.goto("./#/exercises/" + unavailable);
    await expect(page.getByText("This exercise is unavailable.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to exercises" }),
    ).toBeVisible();
  });
});

test("saves and restores optional menu links from Profile", async ({
  page,
}) => {
  let hidden: string[] = [];
  let language = "en";
  await page.route("**/rest/v1/profiles?**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        user_id: member,
        username: "fixture_member",
        display_name: "Test Athlete",
        avatar: "bolt",
        language,
        timezone: "Europe/Brussels",
        units: "metric",
        hidden_menu_items: hidden,
      },
    });
  });
  await page.route("**/rest/v1/rpc/save_hidden_menu_items", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    hidden = route.request().postDataJSON().p_hidden;
    await route.fulfill({
      status: 204,
      headers: { "access-control-allow-origin": "*" },
    });
  });

  await page.goto("./#/profile");
  await page.getByRole("tab", { name: "Appearance" }).click();
  const form = page.getByRole("form", { name: "Menu visibility", exact: true });
  const links = page.locator("#app-navigation nav");
  await expect(form.getByRole("checkbox", { checked: true })).toHaveCount(11);
  const diary = form.getByRole("checkbox", { name: "Food diary", exact: true });
  const progress = form.getByRole("checkbox", {
    name: "Progress",
    exact: true,
  });
  const coaching = form.getByRole("checkbox", {
    name: "Coaching",
    exact: true,
  });
  const save = form.getByRole("button", { name: "Save menu preferences" });
  await diary.focus();
  await page.keyboard.press("Space");
  await progress.uncheck();
  await coaching.uncheck();
  await save.click();
  await expect(form.getByRole("status")).toHaveText("Menu preferences saved.");
  expect(hidden).toEqual(["diary", "progress", "coaching"]);
  for (const route of ["diary", "progress", "coaching"]) {
    await expect(links.locator('a[href="#/' + route + '"]')).toHaveCount(0);
  }
  for (const route of ["profile", "notifications", "foods"]) {
    await expect(links.locator('a[href="#/' + route + '"]')).toHaveCount(1);
  }
  await expect(links.locator('a[href="#/privacy"]')).toHaveCount(0);

  await page.goto("./#/diary?date=2026-02-13");
  await expect(page.getByRole("heading", { name: "Food diary" })).toBeVisible();
  await page.goto("./#/profile?tab=appearance");
  await page.reload();
  await expect(diary).not.toBeChecked();
  await expect(progress).not.toBeChecked();
  await expect(coaching).not.toBeChecked();
  await diary.check();
  await progress.check();
  await coaching.check();
  await save.click();
  await expect(form.getByRole("status")).toHaveText("Menu preferences saved.");
  expect(hidden).toEqual([]);
  await expect(links.locator('a[href="#/diary"]')).toHaveCount(1);
  await expect(links.locator('a[href="#/progress"]')).toHaveCount(1);
  await expect(links.locator('a[href="#/coaching"]')).toHaveCount(1);

  language = "nl";
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Zichtbaarheid van menu-items" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test.describe("trainer application reviews", () => {
  test.use({ admin: true });

  test("identifies each pending trainer application by username", async ({
    page,
  }) => {
    const applications = [
      {
        id: "45000000-0000-4000-8000-000000000011",
        applicant_id: "45000000-0000-4000-8000-000000000021",
        applicant_username: "coach_sam",
      },
      {
        id: "45000000-0000-4000-8000-000000000012",
        applicant_id: "45000000-0000-4000-8000-000000000022",
        applicant_username: "coach_alex",
      },
    ];
    await page.route("**/rpc/admin_trainer_applications", async (route) => {
      if (route.request().method() === "OPTIONS") return route.fallback();
      expect(route.request().postDataJSON()).toEqual({ p_offset: 0 });
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: applications.map((application) => ({
          ...application,
          biography: "Training biography",
          specialties: "Strength",
          qualifications: "Training certification",
          experience: "Coaching experience",
          motivation: "Support trainees",
          website_url: null,
          status: "pending",
          created_at: "2026-02-13T00:00:00Z",
        })),
      });
    });

    await page.goto("./#/administration");
    const pending = page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "Pending review" }),
    });
    await expect(pending).toHaveCount(2);
    for (const { applicant_username: username } of applications) {
      const application = pending.filter({
        has: page.getByText(`@${username}`, { exact: true }),
      });
      await expect(
        application.getByText("Username", { exact: true }),
      ).toBeVisible();
      await expect(
        application.getByRole("button", { name: "Approve" }),
      ).toBeVisible();
    }
  });
});

test.describe("coached trainee progress", () => {
  test.use({ trainer: true });

  test("switches trainee sections, records a measurement and rechecks access on return", async ({
    browserName,
    page,
  }) => {
    const trainee = "45000000-0000-4000-8000-000000000075";
    const relation = "45000000-0000-4000-8000-000000000076";
    const workout = "45000000-0000-4000-8000-000000000077";
    const exercise = "45000000-0000-4000-8000-000000000078";
    const savedId = "45000000-0000-4000-8000-000000000079";
    const videoId = "45000000-0000-4000-8000-000000000080";
    const day = "2026-02-13";
    const measurements: BodyMeasurement[] = [
      {
        id: workout,
        owner_id: trainee,
        measured_on: day,
        metric: "bodyweight",
        quantity: 85,
        created_at: day + "T12:00:00Z",
      },
    ];
    let active = true;
    let bodyReads = 0;
    let note: { id: string; body: string } | undefined;
    const videoReplies: object[] = [];
    const chat: object[] = [];
    await page.route("https://i.ytimg.com/**", (route) => route.abort());
    await page.route("**/rest/v1/**", async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS" || request.method() === "HEAD")
        return route.fallback();
      const url = new URL(request.url());
      const reply = (json: unknown) =>
        route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json,
        });
      switch (url.pathname) {
        case "/rest/v1/rpc/coaching_connections":
          return reply([
            {
              id: relation,
              trainer_id: member,
              trainee_id: trainee,
              status: "accepted",
              username: "test_trainee",
              display_name: "Test Trainee",
              avatar: "bolt",
            },
          ]);
        case "/rest/v1/coaching_messages":
          return reply(chat);
        case "/rest/v1/rpc/send_coaching_message": {
          expect(request.postDataJSON()).toMatchObject({
            p_relation: relation,
            p_body: "Great session!",
          });
          chat.push({
            id: 1,
            body: "Great session!",
            created_at: day + "T13:00:00Z",
            author_id: member,
            coaching_videos: [],
          });
          return reply(1);
        }
        case "/rest/v1/rpc/my_trainees":
          return reply(
            active
              ? [
                  {
                    id: relation,
                    display_name: "Test Trainee",
                    username: "test_trainee",
                    avatar: "bolt",
                  },
                ]
              : [],
          );
        case "/rest/v1/rpc/coaching_profile":
          expect(request.postDataJSON()).toEqual({ p_relation: relation });
          return reply(
            active
              ? [
                  {
                    user_id: trainee,
                    username: "test_trainee",
                    display_name: "Test Trainee",
                    avatar: "bolt",
                    language: "en",
                    timezone: "Europe/Brussels",
                    units: "metric",
                  },
                ]
              : [],
          );
        case "/rest/v1/trainee_coaching_info":
          return reply(
            url.searchParams.get("owner_id") === "eq." + trainee
              ? { owner_id: trainee, allergies: "Sesame", notes: "" }
              : null,
          );
        case "/rest/v1/coaching_videos":
          expect(url.searchParams.get("relationship_id")).toBe(
            "eq." + relation,
          );
          if (url.searchParams.has("id"))
            expect(url.searchParams.get("id")).toBe(`eq.${videoId}`);
          return reply([
            {
              id: videoId,
              relationship_id: relation,
              youtube_id: "abcdefghijk",
              caption: "Check my pull-up form",
              recorded_on: day,
              trainer_relationships: {
                trainee_id: trainee,
                status: "accepted",
              },
            },
          ]);
        case "/rest/v1/private_coaching_notes":
          if (request.method() === "POST") {
            const input = request.postDataJSON();
            expect(input.relationship_id).toBe(relation);
            note = { id: savedId, body: input.body };
            return reply(null);
          }
          if (request.method() === "PATCH") {
            expect(url.searchParams.get("relationship_id")).toBe(
              "eq." + relation,
            );
            expect(url.searchParams.get("id")).toBe("eq." + savedId);
            note = { id: savedId, body: request.postDataJSON().body };
            return reply(null);
          }
          if (request.method() === "DELETE") {
            expect(url.searchParams.get("id")).toBe("eq." + savedId);
            note = undefined;
            return reply(null);
          }
          expect(url.searchParams.get("relationship_id")).toBe(
            "eq." + relation,
          );
          return reply(note ? [note] : []);
        case "/rest/v1/coaching_video_comments":
          if (request.method() === "POST") {
            expect(request.postDataJSON()).toEqual({
              video_id: videoId,
              body: "Start from a full hang",
            });
            videoReplies.push({
              id: "trainer-reply",
              author_id: member,
              body: "Start from a full hang",
              created_at: day + "T13:00:00Z",
            });
          }
          return reply(videoReplies);
        case "/rest/v1/notifications":
          return reply(
            active
              ? ["coaching_video_requested", "coaching_video_replied"].map(
                  (event) => ({
                    id: event,
                    owner_id: member,
                    event,
                    coaching_video_id: videoId,
                    coaching_videos: {
                      relationship_id: relation,
                      trainer_relationships: { trainee_id: trainee },
                    },
                    read_at: null,
                    created_at: day + "T12:15:00Z",
                  }),
                )
              : [],
          );
        case "/rest/v1/rpc/nutrition_daily":
          expect(request.postDataJSON().p_subject).toBe(trainee);
          return reply([{ day, actual: 1800, target: 2000, partial: false }]);
        case "/rest/v1/diary_entries":
          expect(url.searchParams.get("owner_id")).toBe("eq." + trainee);
          return reply(
            url.searchParams.get("logged_on") === "eq." + day
              ? [
                  {
                    id: savedId,
                    title: "Fixture lunch",
                    logged_time: "12:00:00",
                    origin: "custom",
                    unit: "portion",
                    quantity: 1,
                    status: "consumed",
                  },
                ]
              : [],
          );
        case "/rest/v1/exercises":
          expect(url.searchParams.get("or")).toContain(
            "owner_id.eq." + trainee,
          );
          return reply([
            { id: exercise, name_en: "Pull-up", fields: ["reps"] },
          ]);
        case "/rest/v1/rpc/training_daily":
          expect(request.postDataJSON()).toMatchObject({
            p_subject: trainee,
            p_exercise: exercise,
            p_metric: "reps",
          });
          return reply([
            { day, actual: 10, target: 12, best_set: 10, completed_sets: 1 },
          ]);
        case "/rest/v1/rpc/personal_best":
          expect(request.postDataJSON().p_subject).toBe(trainee);
          return reply([
            {
              day,
              workout_id: workout,
              value: 10,
              exercise_index: 1,
              set_index: 1,
            },
          ]);
        case "/rest/v1/body_measurements":
          expect(url.searchParams.get("owner_id")).toBe("eq." + trainee);
          bodyReads++;
          return reply(measurements);
        case "/rest/v1/rpc/add_coaching_measurement": {
          const input = request.postDataJSON();
          expect(input).toMatchObject({
            p_relation: relation,
            p_metric: "bodyweight",
            p_quantity: 84.5,
          });
          measurements.push({
            id: savedId,
            owner_id: trainee,
            measured_on: input.p_measured_on,
            metric: "bodyweight",
            quantity: 84.5,
            created_at: input.p_measured_on + "T12:00:00Z",
          });
          return reply(savedId);
        }
        default:
          return route.fallback();
      }
    });

    await page.goto("./#/my-trainees");
    await page.getByRole("link", { name: "Test Trainee" }).click();
    await expect(
      page.getByRole("heading", { name: "Test Trainee" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Shared by the trainee" })
        .getByText("Sesame"),
    ).toBeVisible();
    const sections = page.getByRole("navigation", { name: "Trainee sections" });
    const activeSection = sections.locator('[aria-current="page"]');
    const videos = page.getByRole("region", { name: "Video feedback" });
    const notes = page.getByRole("region", { name: "Private notes" });
    await expect(activeSection).toHaveText("Coaching Overview");
    await expect(videos).toHaveCount(0);
    await expect(notes).toHaveCount(0);
    const chatDraft = page.getByLabel(
      "Write a message or paste a YouTube link",
    );
    await chatDraft.fill("Great session!");
    await sections.getByRole("link", { name: "Conversation" }).click();
    await expect(activeSection).toHaveText("Conversation");
    await expect(chatDraft).toHaveValue("Great session!");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Great session!")).toBeVisible();
    const videoTab = page.getByRole("link", { name: "Video feedback" });
    await videoTab.focus();
    await page.keyboard.press("Enter");
    await expect(videoTab).toHaveAttribute("aria-current", "page");
    await expect(videos.getByText("Check my pull-up form")).toBeVisible();
    await expect(page.getByRole("region", { name: "Food diary" })).toHaveCount(
      0,
    );
    await sections.getByRole("link", { name: "Private notes" }).click();
    await expect(notes).toBeVisible();
    await expect(videos).toHaveCount(0);
    if (browserName !== "firefox") {
      const accessibility = await new AxeBuilder({ page })
        .include('nav[aria-label="Trainee sections"]')
        .include('section[aria-labelledby="private-notes"]')
        .analyze();
      expect(accessibility.violations).toEqual([]);
    }
    await notes.getByRole("textbox").fill("Increase warm-up time");
    await notes.getByRole("button", { name: "Add note" }).click();
    await expect(notes.getByText("Increase warm-up time")).toBeVisible();
    await notes.getByRole("button", { name: "Edit" }).click();
    await notes.getByRole("textbox").fill("Extend warm-up by five minutes");
    await notes.getByRole("button", { name: "Save changes" }).click();
    await expect(
      notes.getByText("Extend warm-up by five minutes"),
    ).toBeVisible();
    await notes.getByRole("button", { name: "Delete" }).click();
    await notes.getByRole("button", { name: "Delete" }).click();
    await expect(notes.getByText("Extend warm-up by five minutes")).toHaveCount(
      0,
    );
    await page.goto("./#/notifications");
    const videoDestination = `#/my-trainees/${relation}?tab=videos&video=${videoId}`;
    await expect(
      page.getByRole("link", {
        name: "You received a reply to a video conversation.",
      }),
    ).toHaveAttribute("href", videoDestination);
    await page
      .getByRole("link", { name: "A coaching video was shared with you." })
      .click();
    await expect(page.getByLabel("Write a reply")).toBeVisible();
    await page.getByLabel("Write a reply").fill("Start from a full hang");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("Start from a full hang")).toBeVisible();
    await page.goto(`./#/my-trainees/${relation}?video=${videoId}`);
    await expect(page.getByLabel("Write a reply")).toBeVisible();
    await page.getByRole("button", { name: "All videos" }).click();
    await expect(videoTab).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveURL(
      new RegExp(`/my-trainees/${relation}\\?tab=videos$`),
    );
    await page.goto("./#/coaching/" + relation);
    await expect(page).toHaveURL(new RegExp(`/my-trainees/${relation}$`));
    await page
      .locator("main")
      .getByRole("link", { name: "Progress", exact: true })
      .click();
    await expect(page.getByText("Viewing Test Trainee’s data")).toBeVisible();
    const table = page
      .locator("summary")
      .filter({ hasText: "View data table" });
    await table.click();
    await expect(
      page.getByRole("table").getByRole("cell", { name: "1,800" }),
    ).toBeVisible();
    await page.getByRole("table").getByRole("link").click();
    await expect(page).toHaveURL(
      new RegExp("/my-trainees/" + relation + "\\?date=" + day + "$"),
    );
    await expect(page.getByLabel("Diary date")).toHaveValue(day);
    const diary = page.getByRole("region", { name: "Food diary" });
    await expect(diary.getByText("Fixture lunch")).toBeVisible();
    await expect(
      diary.getByRole("button", { name: "Manage targets" }),
    ).toBeVisible();
    for (const name of ["Log food", "Edit", "Delete"]) {
      await expect(
        diary.getByRole("button", { name, exact: true }),
      ).toHaveCount(0);
    }
    await page
      .locator("main")
      .getByRole("link", { name: "Progress", exact: true })
      .click();

    await page.getByRole("button", { name: "Training", exact: true }).click();
    await page.getByRole("button", { name: "Pull-up", exact: true }).click();
    await expect(
      page.getByRole("link", { name: "View workout" }),
    ).toHaveAttribute(
      "href",
      "#/my-trainees/" + relation + "/workouts/" + workout,
    );
    await table.click();
    await expect(
      page.getByRole("table").getByRole("cell", { name: "10", exact: true }),
    ).toBeVisible();

    await sections.getByRole("link", { name: "Body measurements" }).click();
    await expect(activeSection).toHaveText("Body measurements");
    await expect(page.getByRole("heading", { name: "85 kg" })).toBeVisible();
    await page.getByRole("button", { name: "Log body measurement" }).click();
    await page.getByLabel("Value (kg)").fill("84.5");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: "Body measurement saved." }),
    ).toBeVisible();
    await expect(page.locator(".report-plot .recharts-line")).toBeVisible();
    await table.click();
    await expect(
      page.getByRole("table").getByRole("cell", { name: "84.5" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Delete", exact: true }),
    ).toHaveCount(0);

    await page.goto("./#/my-trainees");
    await expect(
      page.getByRole("link", { name: "Test Trainee" }),
    ).toBeVisible();
    active = false;
    const previousReads = bodyReads;
    await page.goto("./#/my-trainees/" + relation + "/progress?tab=body");
    await expect(
      page.getByText("This coaching relationship is unavailable."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Log body measurement" }),
    ).toHaveCount(0);
    expect(bodyReads).toBe(previousReads);
    await page.goto(`./#/my-trainees/${relation}?tab=notes`);
    await expect(
      page.getByText("This coaching relationship is unavailable."),
    ).toBeVisible();
    await expect(notes).toHaveCount(0);
  });
});

test.describe("trainer connections", () => {
  test.use({ trainer: true });

  test("searches a coach's roster and shows cancelled incoming requests only in Archived", async ({
    page,
    isMobile,
  }) => {
    const roster: Relationship[] = Array.from({ length: 27 }, (_, index) => ({
      id:
        "45000000-0000-4000-8000-" + (100 + index).toString().padStart(12, "0"),
      trainer_id: member,
      trainee_id:
        "45000000-0000-4000-8000-" + (200 + index).toString().padStart(12, "0"),
      status: "accepted",
      username: index === 21 ? "delacroix" : "member_" + index,
      display_name:
        index === 21 ? "Élodie Delacroix" : "Trainee " + (index + 1),
      avatar: "bolt",
      updated_at: "2026-02-13T00:00:00Z",
    }));
    const archiveId = "45000000-0000-4000-8000-000000000240";
    await page.route("**/rest/v1/rpc/my_trainees", async (route) => {
      if (route.request().method() === "OPTIONS") return route.fallback();
      const { p_search, p_offset } = route.request().postDataJSON();
      const term = String(p_search).replace(/^@/, "").toLowerCase();
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: roster
          .filter((row) =>
            `${row.display_name} ${row.username}`
              .normalize("NFD")
              .replace(/\p{M}/gu, "")
              .toLowerCase()
              .includes(term),
          )
          .slice(p_offset, p_offset + 26),
      });
    });
    await page.route("**/rest/v1/rpc/coaching_connections", async (route) => {
      if (route.request().method() === "OPTIONS") return route.fallback();
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: [
          ...roster,
          { ...roster[21], id: archiveId, status: "cancelled" },
          {
            ...roster[0],
            id: "45000000-0000-4000-8000-000000000241",
            trainee_id: "45000000-0000-4000-8000-000000000242",
            display_name: "Archived Trainee",
            username: "archived_trainee",
            status: "cancelled",
          },
        ],
      });
    });
    await page.route("**/rest/v1/notifications?**", async (route) => {
      if (route.request().method() !== "GET") return route.fallback();
      await route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: [
          {
            id: "45000000-0000-4000-8000-000000000243",
            owner_id: member,
            event: "cancelled",
            related_id: archiveId,
            created_at: "2026-02-13T00:00:00Z",
            read_at: null,
          },
        ],
      });
    });

    if (isMobile)
      await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "My Trainees" }).click();
    const cards = page.getByRole("article");
    await expect(cards).toHaveCount(25);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(cards).toHaveCount(2);
    await page.getByRole("button", { name: "Previous", exact: true }).click();
    await expect(cards).toHaveCount(25);
    await expect(page.getByText("Archived Trainee")).toHaveCount(0);
    const search = page.getByRole("searchbox", {
      name: "Search trainees by name or username",
    });
    await search.fill("  ELODIE  ");
    await expect(cards).toHaveCount(1);
    await expect(
      cards.getByRole("heading", { name: "Élodie Delacroix" }),
    ).toBeVisible();
    await expect(
      cards.getByRole("link", { name: "Élodie Delacroix" }),
    ).toBeVisible();
    await search.fill("@MEMBER_20");
    await expect(cards).toHaveCount(1);
    await expect(
      cards.getByRole("heading", { name: "Trainee 21" }),
    ).toBeVisible();
    await search.fill("archived_trainee");
    await expect(cards).toHaveCount(0);
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "No trainees match your search." }),
    ).toBeVisible();
    await search.clear();
    await expect(cards).toHaveCount(25);

    await page.goto("./#/coaching");
    await expect(
      page.getByText("You don’t have any coaching connections yet."),
    ).toBeVisible();
    await expect(cards).toHaveCount(0);
    const archiveTab = page.getByRole("button", {
      name: "Archived",
      exact: true,
    });
    await archiveTab.click();
    await expect(cards).toHaveCount(2);
    await expect(
      cards.getByRole("heading", { name: "Archived Trainee" }),
    ).toBeVisible();
    await expect(cards.getByRole("link")).toHaveCount(0);
    await page.goto("./#/notifications");
    await page
      .getByRole("link", { name: "A trainee cancelled a coaching request." })
      .click();
    await expect(archiveTab).toHaveAttribute("aria-pressed", "true");
    await expect(cards).toHaveCount(2);
    await page.getByRole("button", { name: "My Coach", exact: true }).click();
    await expect(cards).toHaveCount(0);
  });
});

test("archives outgoing requests cancelled from Connections and Find trainers", async ({
  page,
}) => {
  const trainer = "45000000-0000-4000-8000-000000000051";
  const relations: Relationship[] = [];
  const cancelled: string[] = [];
  const displayName = "Coach Rowan";
  const username = "coach_rowan";
  await page.route("**/rest/v1/rpc/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fallback();
    const headers = { "access-control-allow-origin": "*" };
    const reply = (json: unknown) => route.fulfill({ json, headers });
    switch (new URL(request.url()).pathname) {
      case "/rest/v1/rpc/trainer_directory":
        return reply([
          {
            user_id: trainer,
            username,
            display_name: displayName,
            avatar: "bolt",
            biography: "Training coach",
            specialties: "Strength",
            website_url: null,
          },
        ]);
      case "/rest/v1/rpc/coaching_connections":
        return reply(relations);
      case "/rest/v1/rpc/request_coaching": {
        expect(request.postDataJSON()).toEqual({ p_trainer: trainer });
        const id = "45000000-0000-4000-8000-00000000006" + relations.length;
        relations.unshift({
          id,
          trainer_id: trainer,
          trainee_id: member,
          status: "pending",
          username,
          display_name: displayName,
          avatar: "bolt",
          updated_at: "2026-02-13T00:00:00Z",
        });
        return reply(id);
      }
      case "/rest/v1/rpc/change_coaching": {
        const payload = request.postDataJSON();
        const pending = relations.find((row) => row.status === "pending");
        expect(payload).toEqual({
          p_relation: pending?.id,
          p_status: "cancelled",
        });
        pending!.status = "cancelled";
        cancelled.push(payload.p_relation);
        return route.fulfill({ status: 204, headers });
      }
      default:
        return route.fallback();
    }
  });

  await page.goto("./#/coaching?view=archived");
  const archive = page.getByRole("button", { name: "Archived", exact: true });
  const connections = page.getByRole("button", {
    name: "My Coach",
    exact: true,
  });
  const find = page.getByRole("button", { name: "Find a Coach" });
  const request = page.getByRole("button", { name: "Request coaching" });
  const cancel = page.getByRole("button", { name: "Cancel request" });
  const success = page
    .getByRole("status")
    .filter({ hasText: "Coaching request cancelled." });
  const cards = page.getByRole("article").filter({ hasText: displayName });
  await expect(archive).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("No archived connections.")).toBeVisible();
  await find.click();
  await page.getByRole("button", { name: "View Profile" }).click();
  await expect(page.getByRole("dialog")).toContainText("Strength");
  await page.keyboard.press("Escape");
  await request.click();
  await expect(cancel).toBeVisible();
  await connections.click();
  await expect(connections).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Disconnect" })).toHaveCount(0);
  await cancel.press("Enter");
  await expect(success).toBeVisible();
  await expect(cards).toHaveCount(0);
  await expect(cancel).toHaveCount(0);
  await archive.click();
  await expect(cards).toContainText("Trainer · Cancelled");
  await expect(cancel).toHaveCount(0);
  await find.click();
  await request.click();
  await cancel.click();
  await expect(request).toBeEnabled();
  await expect(success).toBeVisible();
  expect(new Set(cancelled).size).toBe(2);
  await connections.click();
  await expect(cards).toHaveCount(0);
  await page.goto("./#/coaching?view=archived");
  await expect(cards).toHaveCount(2);
});

for (const theme of ["basic", "fancy"] as const) {
  test.describe(theme + " goals", () => {
    test.use({ diaryTheme: theme });
    test("creates and edits goals using optional rewards and archives outcomes", async ({
      page,
    }) => {
      await exerciseGoals(page, theme);
    });
  });
}
async function exerciseGoals(page: Page, theme: "basic" | "fancy") {
  const legacy: GoalSummary = {
    id: "45000000-0000-4000-8000-000000000031",
    name: "Earlier pull-up goal",
    reward: null,
    outcome: null,
    created_at: "2026-03-01T10:00:00Z",
    description: null,
    deadline: null,
    archived: false,
  };
  const newId = "45000000-0000-4000-8000-000000000032";
  const rows = new Map([[legacy.id, legacy]]);
  await page.clock.setFixedTime(new Date("2026-06-02T12:00:00Z"));
  await page.route("**/rest/v1/goals**", async (route) => {
    const request = route.request();
    const headers = { "access-control-allow-origin": "*" };
    if (request.method() === "OPTIONS") return route.fallback();
    const filters = new URL(request.url()).searchParams;
    const matching = [...rows.values()].filter(
      (row) => row.archived === (filters.get("archived") === "eq.true"),
    );
    if (request.method() === "HEAD") {
      return route.fulfill({
        headers: {
          ...headers,
          "access-control-expose-headers": "content-range",
          "content-range":
            "*/" + (filters.has("deadline") ? 0 : matching.length),
        },
      });
    }
    if (request.method() === "GET")
      return route.fulfill({ json: matching, headers });
    const id = filters.get("id")?.replace(/^eq\./, "") ?? newId;
    rows.set(id, {
      reward: null,
      outcome: null,
      created_at: "2026-03-01T10:00:00Z",
      archived: false,
      ...rows.get(id),
      ...request.postDataJSON(),
      id,
    });
    if (filters.get("select") === "id")
      return route.fulfill({ json: { id }, headers });
    return route.fulfill({ status: 204, headers });
  });
  await page.goto("./#/goals");
  await page.getByRole("button", { name: "Create goal" }).click();
  const title = page.getByLabel("Title", { exact: true });
  const description = page.getByLabel("Description", { exact: true });
  const deadline = page.getByLabel("Deadline", { exact: true });
  const save = page.getByRole("button", { name: "Save changes" });
  await expect(
    page.locator("form").locator("input, textarea, select"),
  ).toHaveCount(4);
  const reward = page.getByLabel("Reward/Treat (optional)");
  await expect(reward).not.toHaveAttribute("required");
  await title.fill("Reach my weight goal");
  await description.fill("   ");
  await deadline.fill("2027-06-04");
  await save.click();
  await expect(page.getByRole("alert")).toContainText("Enter a title");
  expect(rows.size).toBe(1);
  await description.fill("Check in weekly and review the trend.");
  const created = page.waitForRequest(
    (request) =>
      request.url().includes("/rest/v1/goals") && request.method() === "POST",
  );
  await save.click();
  expect((await created).postDataJSON()).toEqual({
    name: "Reach my weight goal",
    description: "Check in weekly and review the trend.",
    deadline: "2027-06-04",
    reward: null,
    manual_progress: null,
  });
  await expect(
    page.getByRole("heading", { name: "Reach my weight goal" }),
  ).toBeVisible();
  await expect(page.locator('time[datetime="2027-06-04"]')).toBeVisible();
  const earlier = page.getByRole("article").filter({ hasText: legacy.name });
  await earlier.getByRole("button", { name: "Edit" }).click();
  await expect(title).toHaveValue(legacy.name);
  await expect(
    earlier.getByRole("button", { name: "Fail", exact: true }),
  ).toBeDisabled();
  await description.fill("Complete 3×12 pull-ups.");
  await deadline.fill("2027-07-04");
  await reward.fill("  New shoes  ");
  const updated = page.waitForRequest(
    (request) =>
      request.url().includes("/rest/v1/goals") && request.method() === "PATCH",
  );
  await save.click();
  expect((await updated).postDataJSON()).toEqual({
    name: legacy.name,
    description: "Complete 3×12 pull-ups.",
    deadline: "2027-07-04",
    reward: "New shoes",
  });
  await expect(earlier.getByText("Complete 3×12 pull-ups.")).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(
    theme === "basic" ? 0 : 2,
  );
  if (theme === "fancy") {
    await expect(
      page.getByRole("button", { name: "Active goals (2)" }),
    ).toBeVisible();
    await expect(earlier.getByRole("progressbar")).toHaveAccessibleName(
      "Time elapsed · " + legacy.name,
    );
    const audit = await new AxeBuilder({ page })
      .include(".fancy-goals")
      .analyze();
    expect(audit.violations).toEqual([]);
    await earlier.getByRole("button", { name: "Archive goal" }).press("Enter");
    await page.getByRole("button", { name: "Archived goals (1)" }).click();
    await earlier.getByRole("button", { name: "Restore goal" }).click();
    await expect(
      page.getByRole("button", { name: "Active goals (2)" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Active goals (2)" }).click();
  }
  await expect(earlier).toContainText("New shoes");
  await earlier.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(earlier).toHaveCount(0);
  expect(rows.get(legacy.id)).toMatchObject({
    outcome: "completed",
    archived: true,
  });
  await page
    .getByRole("article")
    .getByRole("button", { name: "Fail", exact: true })
    .press("Enter");
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByRole("button", { name: /^Archived goals/ }).click();
  await expect(earlier.getByText("Completed", { exact: true })).toBeVisible();
  await expect(page.getByText("Failed", { exact: true })).toBeVisible();
  await earlier.getByRole("button", { name: "Restore goal" }).click();
  await expect(earlier).toHaveCount(0);
  expect(rows.get(legacy.id)).toMatchObject({
    reward: "New shoes",
    outcome: null,
    archived: false,
  });
}

test.describe("Dutch Fancy goals", () => {
  test.use({ language: "nl", diaryTheme: "fancy", reducedMotion: "reduce" });
  test("shows local deadlines and counts beyond the current page", async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date("2026-03-28T23:30:00Z"));
    await page.route("**/rest/v1/goals**", async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fallback();
      const filters = new URL(request.url()).searchParams;
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "content-range",
      };
      if (request.method() === "HEAD") {
        const total =
          filters.get("archived") === "eq.true"
            ? 4
            : filters.get("deadline") === "eq.2026-03-29"
              ? 2
              : filters.get("deadline") === "lt.2026-03-29"
                ? 3
                : 26;
        return route.fulfill({
          headers: { ...headers, "content-range": "*/" + total },
        });
      }
      return route.fulfill({
        headers,
        json: ["2026-03-29", "2026-03-28", null].map((deadline, index) => ({
          deadline,
          id: String(index),
          name: "Doel " + index,
          created_at: "2026-03-01T10:00:00Z",
          archived: false,
        })),
      });
    });
    await page.goto("./#/goals");
    await expect(
      page.getByRole("button", { name: "Actieve doelen (26)" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Gearchiveerde doelen (4)" }),
    ).toBeVisible();
    await expect(page.locator(".goal-tiles dd")).toHaveText([
      "26",
      "2",
      "3",
      "4",
    ]);
    await expect(page.locator(".goal-status")).toHaveText([
      "Deadline vandaag",
      "Verlopen",
      "Geen deadline",
    ]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});

test("confirms account deletion from Profile and handles a stale session", async ({
  page,
}) => {
  let deletionRequests = 0;
  const headers = { "access-control-allow-origin": "*" };
  await page.route("**/functions/v1/delete-account", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    expect(route.request().postDataJSON()).toEqual({ confirm: true });
    deletionRequests++;
    return route.fulfill(
      deletionRequests === 1
        ? { headers, status: 403, json: { outcome: "reauthenticate" } }
        : { headers, json: { outcome: "deleted" } },
    );
  });
  await page.route("**/auth/v1/logout**", async (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    return route.fulfill({ headers, status: 204 });
  });

  const trigger = page.getByRole("button", {
    name: "Delete my account",
    exact: true,
  });
  const dialog = page.getByRole("dialog", {
    name: "Are you sure you want to delete your account?",
  });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const confirm = dialog.getByRole("button", { name: "Delete my account" });

  await page.goto("./#/privacy");
  await expect(page).toHaveURL(/#\/profile\?tab=privacy$/);
  await expect(trigger).toHaveCount(1);
  await trigger.click();
  await expect(dialog).toBeVisible();
  await cancel.click();
  await expect(dialog).toBeHidden();
  expect(deletionRequests).toBe(0);

  await page.goto("./#/profile");
  await page.getByRole("tab", { name: "Data and privacy" }).click();
  await trigger.click();
  await expect(dialog.getByText(/permanently removes/)).toBeVisible();
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(deletionRequests).toBe(0);

  await trigger.click();
  await confirm.click();
  await expect(dialog.getByRole("alert")).toHaveText(
    /Sign out and sign in again/,
  );
  expect(deletionRequests).toBe(1);
  await confirm.click();
  await expect(
    page.getByRole("heading", { name: "Welcome back." }),
  ).toBeVisible();
  expect(deletionRequests).toBe(2);
});

for (const theme of ["basic", "fancy"] as const) {
  test.describe(`${theme} Food Diary`, () => {
    test.use({ diaryTheme: theme });
    test("logs and edits portions and measured weight on a tagged diary date", async ({
      page,
    }) => exerciseDatedDiary(page, theme));
  });
}

async function exerciseDatedDiary(page: Page, theme: "basic" | "fancy") {
  const foodId = "45000000-0000-4000-8000-000000000002";
  const foodName = "Fixture chocolate bites";
  let savedFood: FoodInput | undefined;
  let savedEntry: DiaryDraft | undefined;
  const tagsByDay = new Map<string, Set<string>>();
  await page.route("**/rest/v1/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fallback();
    const headers = { "access-control-allow-origin": "*" };
    const url = new URL(request.url());
    switch (url.pathname) {
      case "/rest/v1/food_categories":
        return route.fulfill({
          headers,
          json: [{ id: "other", name_en: "Other", name_nl: "Overig" }],
        });
      case "/rest/v1/rpc/search_foods":
        return route.fulfill({
          headers,
          json: savedFood
            ? [{ ...savedFood, id: foodId, creator_id: member }]
            : [],
        });
      case "/rest/v1/rpc/save_food":
        savedFood = request.postDataJSON().p_food as FoodInput;
        return route.fulfill({ headers, json: foodId });
      case "/rest/v1/rpc/save_diary_entry":
        savedEntry = {
          ...savedEntry,
          ...request.postDataJSON().p_entry,
        } as DiaryDraft;
        return route.fulfill({ headers, json: foodId });
      case "/rest/v1/diary_entries":
        return route.fulfill({
          headers,
          json:
            savedEntry &&
            url.searchParams.get("logged_on") === `eq.${savedEntry.logged_on}`
              ? [
                  {
                    ...savedEntry,
                    id: foodId,
                    title: foodName,
                    components: [],
                    values_per_unit: {
                      kcal: null,
                      protein: null,
                      carbs: null,
                      fat: null,
                      saturated: null,
                      unsaturated: null,
                    },
                  },
                ]
              : [],
        });
      case "/rest/v1/diary_day_tags": {
        if (request.method() === "POST") {
          const { logged_on, tag } = request.postDataJSON() as {
            logged_on: string;
            tag: string;
          };
          const tags = tagsByDay.get(logged_on) ?? new Set<string>();
          tags.add(tag);
          tagsByDay.set(logged_on, tags);
          return route.fulfill({ headers, status: 201 });
        }
        const day = url.searchParams.get("logged_on")?.slice(3) ?? "";
        if (request.method() === "DELETE") {
          tagsByDay
            .get(day)
            ?.delete(url.searchParams.get("tag")?.slice(3) ?? "");
          return route.fulfill({ headers, status: 204 });
        }
        return route.fulfill({
          headers,
          json: [...(tagsByDay.get(day) ?? [])].map((tag) => ({ tag })),
        });
      }
      default:
        return route.fallback();
    }
  });

  await page.goto("./#/foods");
  await page.getByRole("button", { name: "Create food" }).click();
  await page.getByLabel("Food name").fill(foodName);
  await page.getByLabel("Size name").fill("One sachet");
  await page.getByLabel("Grams", { exact: true }).fill("38");
  await expect(page.getByLabel("Barcodes (optional)")).toBeEmpty();
  await expect(page.getByLabel("URL (optional)")).toBeEmpty();
  await page.getByRole("button", { name: "Save food", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Create food" })).toBeHidden();
  expect(savedFood).toMatchObject({
    basis: "g",
    barcodes: [],
    links: [],
    servings: [{ name: "One sachet", quantity: 38 }],
  });

  await page.goto("./#/diary?date=2026-02-13");
  const sick = page.getByRole("button", { name: "Felt sick" });
  const workEvent = page.getByRole("button", { name: "Work event" });
  await sick.click();
  await expect(sick).toHaveAttribute("aria-pressed", "true");
  await workEvent.click();
  await expect(workEvent).toHaveAttribute("aria-pressed", "true");
  await expect(sick).toHaveAttribute("aria-pressed", "true");

  const log = page.getByRole("button", {
    name: theme === "fancy" ? "Search foods" : "Log food",
    exact: true,
  });
  const diaryEditorHeading = page.getByRole("heading", {
    name: "Log food",
    exact: true,
  });
  const save = page.getByRole("button", {
    name: "Save changes",
    exact: true,
  });
  const pick = page.getByRole("button", { name: foodName });
  const size = page.getByLabel("Size", { exact: true });
  const portions = page.getByLabel("Portions", { exact: true });
  const grams = page.getByLabel("Total grams", { exact: true });

  await log.click();
  await pick.click();
  await size.selectOption("One sachet");
  await expect(page.getByLabel("Custom category")).toHaveCount(0);
  await portions.fill("2");
  await expect(grams).toHaveValue("76");
  await grams.fill("85");
  const saveCount = page.waitForRequest("**/rpc/save_diary_entry");
  await save.click();
  expect((await saveCount).postDataJSON().p_entry).toMatchObject({
    food_id: foodId,
    quantity: 85,
    unit: "g",
    portion_count: 2,
    portion_size: "One sachet",
  });
  await expect(diaryEditorHeading).toBeHidden();
  await expect(page.getByText(/2 × One sachet \(85 g\)/)).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(portions).toHaveValue("2");
  await expect(grams).toHaveValue("85");
  await portions.fill("2.5");
  await grams.fill("95");
  const saveEdit = page.waitForRequest("**/rpc/save_diary_entry");
  await save.click();
  expect((await saveEdit).postDataJSON()).toMatchObject({
    p_id: foodId,
    p_entry: { quantity: 95, portion_count: 2.5 },
  });
  await expect(page.getByText(/2.5 × One sachet \(95 g\)/)).toBeVisible();

  await log.click();
  await pick.click();
  await portions.fill("1.5");
  await grams.fill("42.5");
  const saveWeight = page.waitForRequest("**/rpc/save_diary_entry");
  await save.click();
  expect((await saveWeight).postDataJSON().p_entry).toMatchObject({
    food_id: foodId,
    quantity: 42.5,
    unit: "g",
    portion_count: 1.5,
  });
  await expect(diaryEditorHeading).toBeHidden();
  await page.goto("./#/diary?date=2026-02-14");
  await expect(sick).toHaveAttribute("aria-pressed", "false");
  await page.goto("./#/diary?date=2026-02-13");
  await page.reload();
  await expect(sick).toHaveAttribute("aria-pressed", "true");
  await sick.click();
  await expect(sick).toHaveAttribute("aria-pressed", "false");
  await expect(workEvent).toHaveAttribute("aria-pressed", "true");
}

for (const theme of ["basic", "fancy"] as const) {
  test.describe(`${theme} training`, () => {
    test.use({ diaryTheme: theme });
    test("builds a program and logs a workout", async ({ page, isMobile }) => {
      if (theme === "fancy" && !isMobile)
        await page.setViewportSize({ width: 1536, height: 960 });
      await exerciseTraining(page, theme);
    });
  });
}

async function exerciseTraining(page: Page, theme: "basic" | "fancy") {
  const fancy = theme === "fancy";
  const programId = "45000000-0000-4000-8000-000000000240";
  const workoutId = "45000000-0000-4000-8000-000000000241";
  const timestamp = "2026-03-05T12:00:00Z";
  const exercises: Exercise[] = ["Assisted pull-up", "Cable row"].map(
    (name_en, index) => ({
      id: `45000000-0000-4000-8000-00000000025${index}`,
      owner_id: null,
      name_en,
      category: "strength",
      muscle_groups: ["Back"],
      equipment: [],
      instructions: [],
      fields: ["reps"],
      rest_seconds: 90,
      archived_at: null,
      created_at: timestamp,
    }),
  );
  let program: Program | undefined;
  let workout: Workout | undefined;
  await page.route(
    /127\.0\.0\.1:54321\/rest\/v1\/(?:exercises|training_programs|workouts|rpc\/(?:save_program|start_workout|save_workout))(?:\?|$)/,
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = { "access-control-allow-origin": "*" };
      if (request.method() === "OPTIONS") return route.fallback();
      if (request.method() === "HEAD") {
        const activeProgram =
          url.pathname.endsWith("/training_programs") &&
          program &&
          url.searchParams.get("archived_at") === "is.null";
        return route.fulfill({
          status: 200,
          headers: {
            ...headers,
            "content-range": activeProgram ? "0-0/1" : "*/0",
          },
        });
      }

      switch (url.pathname.split("/").at(-1)) {
        case "exercises":
          return route.fulfill({ headers, json: exercises });
        case "training_programs":
          return route.fulfill({ headers, json: program ? [program] : [] });
        case "workouts":
          return route.fulfill({
            headers,
            json: url.searchParams.has("id")
              ? workout
              : workout &&
                  (url.searchParams.get("status") !== "eq.completed" ||
                    workout.status === "completed")
                ? [workout]
                : [],
          });
        case "save_program": {
          const values = request.postDataJSON() as {
            p_name: string;
            p_description: string;
            p_templates: Template[];
          };
          expect(values.p_name).toBe("Pull session");
          expect(values.p_templates[0]?.exercises).toHaveLength(2);
          expect(values.p_templates[0]?.exercises[0]?.sets).toEqual([
            { reps: 8 },
          ]);
          program = {
            id: programId,
            owner_id: member,
            name: values.p_name,
            description: values.p_description,
            templates: values.p_templates,
            archived_at: null,
            created_at: timestamp,
            updated_at: timestamp,
          };
          return route.fulfill({ headers, json: programId });
        }
        case "start_workout": {
          const template = program?.templates[0];
          expect(request.postDataJSON()).toMatchObject({
            p_program: programId,
            p_template: template?.id,
          });
          const prescription = (template?.exercises ?? []).map(
            (plan, index) => ({
              ...plan,
              name_en: exercises[index]?.name_en ?? "",
              fields: exercises[index]?.fields ?? [],
            }),
          );
          workout = {
            id: workoutId,
            owner_id: member,
            program_id: programId,
            title: "Pull session",
            workout_day: "2026-03-05",
            started_at: timestamp,
            finished_at: null,
            status: "active",
            notes: null,
            prescription,
            actual: prescription.map((plan) => ({
              ...plan,
              sets: plan.sets.map(() => ({ status: "pending", actual: {} })),
            })),
            revision: 1,
            updated_at: timestamp,
          };
          return route.fulfill({ headers, json: workoutId });
        }
        case "save_workout": {
          const values = request.postDataJSON() as {
            p_actual: WorkoutDraft["actual"];
            p_finish: boolean;
            p_revision: number;
          };
          if (!workout) throw new Error("Missing test workout");
          expect(values.p_revision).toBe(workout.revision);
          workout = {
            ...workout,
            actual: values.p_actual,
            revision: workout.revision + 1,
          };
          if (values.p_finish) {
            expect(values.p_actual[0]?.sets[0]).toMatchObject({
              status: "completed",
              actual: { reps: 9 },
            });
            workout = {
              ...workout,
              status: "completed",
              finished_at: timestamp,
            };
          }
          return route.fulfill({ headers, json: workout.revision });
        }
      }
      await route.fallback();
    },
  );

  await page.goto("./#/programs");
  await expect(
    page.getByRole("heading", { name: "Training programs" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Quick actions" }),
  ).toHaveCount(fancy ? 1 : 0);
  if (fancy) {
    await expect(
      page.getByRole("link", { name: "Progress", exact: true }).last(),
    ).toHaveAttribute("href", "#/progress");
    await expect(
      page.getByRole("link", { name: "Goals", exact: true }).last(),
    ).toHaveAttribute("href", "#/goals");
  }
  await page.getByRole("button", { name: "Create program" }).click();
  await page.getByLabel("Program name").fill("Pull session");
  await page.getByLabel("Workout template name").fill("Pull day");
  if (fancy)
    await expect(
      page.getByRole("region", { name: "Exercise catalog" }),
    ).toBeVisible();
  for (const exercise of exercises) {
    if (!fancy)
      await page
        .getByRole("button", { name: "Add exercise", exact: true })
        .click();
    await page
      .getByRole("button", {
        name: fancy ? "Add " + exercise.name_en : exercise.name_en,
        exact: true,
      })
      .click();
  }
  const pullUp = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Assisted pull-up" }) });
  await pullUp.getByRole("textbox", { name: "Repetitions" }).fill("8");
  await pullUp.getByRole("textbox", { name: "Repetitions" }).press("Tab");
  await page
    .getByRole("button", { name: fancy ? "Save program" : "Save changes" })
    .click();
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Pull session" }) });
  await expect(card).toBeVisible();
  if (!fancy)
    await card.getByRole("button", { name: "Workout templates" }).click();
  await card
    .getByRole("button", { name: "Start workout", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: fancy ? "Workout in progress" : "Pull session",
    }),
  ).toBeVisible();
  const active = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Assisted pull-up" }) });
  if (fancy) {
    await expect(
      page.getByRole("heading", { name: "Cable row", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "+15 s", exact: true }).click();
    await expect(page.getByRole("timer")).toHaveText("01:45");
    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    expect(
      await page
        .locator("body")
        .evaluate((body) => body.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
  await active.getByLabel("Repetitions").fill("9");
  await active.getByRole("button", { name: "Complete set" }).click();
  if (fancy) {
    await expect(
      page.getByRole("progressbar", { name: "Exercise progress" }),
    ).toHaveAttribute("value", "1");
    await page.getByRole("button", { name: "Cable row", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Cable row", exact: true }),
    ).toBeFocused();
    await page.getByRole("button", { name: "Previous exercise" }).click();
    await expect(active.getByLabel("Repetitions")).toHaveValue("9");
  }
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout history" }),
  ).toBeVisible();
  if (fancy) {
    await page.goto("./#/programs");
    await expect(
      page.getByRole("link", { name: /Pull session/ }),
    ).toHaveAttribute("href", "#/workouts/" + workoutId);
  }
}

for (const language of ["en", "nl"] as const) {
  test.describe("Fancy Progress " + language, () => {
    test.use({ diaryTheme: "fancy", language, reducedMotion: "reduce" });
    test("summarizes the active report and keeps its table accessible", async ({
      page,
      browserName,
    }) => {
      const nl = language === "nl";
      await page.route(
        /\/rest\/v1\/(rpc\/nutrition_daily|rpc\/training_daily|body_measurements|exercises)\b/,
        async (route) => {
          if (route.request().method() === "OPTIONS") return route.fallback();
          const path = new URL(route.request().url()).pathname;
          const json = path.endsWith("nutrition_daily")
            ? [
                {
                  day: "2026-03-01",
                  actual: 1800,
                  target: 1900,
                  partial: false,
                },
                {
                  day: "2026-03-02",
                  actual: null,
                  target: 1900,
                  partial: false,
                },
                {
                  day: "2026-03-03",
                  actual: 2000,
                  target: 2100,
                  partial: false,
                },
              ]
            : path.endsWith("body_measurements")
              ? [
                  { id: "a", measured_on: "2026-03-01", quantity: 75 },
                  { id: "b", measured_on: "2026-03-02", quantity: 72 },
                ]
              : path.endsWith("exercises")
                ? [
                    {
                      id: "45000000-0000-4000-8000-000000000081",
                      name_en: "Personal squat",
                      fields: ["reps"],
                      exercise_favorites: [],
                    },
                  ]
                : [
                    {
                      day: "2026-03-02",
                      actual: 30,
                      target: 30,
                      best_set: 10,
                      completed_sets: 3,
                    },
                  ];
          await route.fulfill({
            headers: { "access-control-allow-origin": "*" },
            json,
          });
        },
      );
      await page.clock.setFixedTime(new Date("2026-03-03T12:00:00Z"));
      await page.goto("./#/progress");
      const summary = page.locator(".report-summary");
      await expect(summary).toContainText(nl ? "1.900 kcal" : "1,900 kcal");
      if (browserName === "chromium") {
        const audit = await new AxeBuilder({ page })
          .include(".fancy-progress")
          .analyze();
        expect(audit.violations).toEqual([]);
      }
      await page.locator(".report-content summary").press("Enter");
      await expect(page.getByRole("table")).toBeVisible();
      await page
        .getByRole("button", { name: "Training", exact: true })
        .press("Enter");
      await expect(page.getByRole("searchbox")).toBeVisible();
      await page
        .getByRole("button", { name: "Personal squat", exact: true })
        .click();
      await expect(summary.locator("dd")).toHaveText(["3", "1"]);
      await page
        .getByRole("button", {
          name: nl ? "Lichaamsmetingen" : "Body measurements",
        })
        .click();
      await expect(summary).toContainText("72 kg");
      await expect(summary).toContainText("-3 kg");
      await expect(
        page.getByRole("button", {
          name: nl ? "Lichaamsmeting loggen" : "Log body measurement",
        }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  });
}

for (const language of ["en", "nl"] as const) {
  test.describe("Fancy achievement collection " + language, () => {
    test.use({ diaryTheme: "fancy", language, reducedMotion: "reduce" });
    test("opts in, filters earned badges and opts out", async ({
      page,
      browserName,
    }) => {
      const nl = language === "nl";
      let enabled = false;
      const rows = [
        ["ten_habit_days", 7, 10, 50],
        ["first_meal", 2, 1, 25],
        ["first_program", 1, 1, 25],
        ["first_workout", 12, 1, 25],
        ["ten_workouts", 12, 10, 75],
        ["hundred_workouts", 12, 100, 200],
        ["april_first_1", 0, 1, 75],
        ["new_year_1", 0, 1, 75],
      ] as const;
      await page.route(
        /\/rest\/v1\/rpc\/(gamification_enabled|set_gamification|my_achievements)$/,
        async (route) => {
          const req = route.request();
          if (req.method() === "OPTIONS") return route.fallback();
          const headers = { "access-control-allow-origin": "*" };
          if (req.url().endsWith("set_gamification")) {
            enabled = req.postDataJSON().p_enabled;
            return route.fulfill({ status: 204, headers });
          }
          if (req.url().endsWith("gamification_enabled"))
            return route.fulfill({ headers, json: enabled });
          expect(enabled).toBe(true);
          return route.fulfill({
            headers,
            json: rows.map(([id, progress, threshold, points]) => ({
              id,
              progress,
              threshold,
              points,
              unlocked: progress >= threshold,
              earned_xp: progress >= threshold ? points : 0,
            })),
          });
        },
      );
      await page.goto("./#/achievements");
      const enable = page.getByRole("button", {
        name: nl ? "Prestaties inschakelen" : "Enable achievements",
      });
      await enable.press("Enter");
      await expect(
        page.getByRole("heading", { name: nl ? "Niveau 2" : "Level 2" }),
      ).toBeVisible();
      await expect(
        page.getByRole("progressbar", {
          name: nl ? "Voortgang per niveau" : "Level progress",
        }),
      ).toHaveAttribute("value", "50");
      const cards = page.getByRole("article");
      await expect(cards).toHaveCount(8);
      const picker = page.getByRole("combobox", {
        name: nl ? "Prestatiecategorie" : "Badge category",
      });
      await picker.selectOption("secret");
      await expect(cards).toHaveCount(1);
      await expect(cards).toContainText("???");
      await picker.selectOption({ label: nl ? "Diversen" : "Miscellaneous" });
      await expect(cards).toHaveCount(1);
      await expect(cards).toContainText(
        nl ? "Sporten is geen grap" : "The Gym is no Joke",
      );
      await expect(cards).toContainText(nl ? "1 april" : "April 1st");
      await picker.selectOption("");

      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (browserName === "chromium") {
        const audit = await new AxeBuilder({ page })
          .include(".fancy-achievements")
          .analyze();
        expect(audit.violations).toEqual([]);
      }
      await page
        .getByRole("button", {
          name: nl ? "Vergrendeld (4)" : "Locked (4)",
          exact: true,
        })
        .press("Space");
      await expect(cards).toHaveCount(4);
      await expect(cards.first()).toContainText("7 / 10");
      await page
        .getByRole("button", {
          name: nl ? "Ontgrendeld (4)" : "Unlocked (4)",
          exact: true,
        })
        .click();
      await expect(cards).toHaveCount(4);
      await page
        .getByRole("button", {
          name: nl ? "Prestaties uitschakelen" : "Disable achievements",
        })
        .click();
      await expect(enable).toBeVisible();
      await expect(cards).toHaveCount(0);
    });
  });
}

test("Basic achievement collection retries a failed opt-in and keeps the original layout", async ({
  page,
}) => {
  let attempts = 0;
  const headers = { "access-control-allow-origin": "*" };
  await page.route("**/rpc/set_gamification", (route) => {
    if (route.request().method() === "OPTIONS") return route.fallback();
    expect(route.request().postDataJSON().p_enabled).toBe(true);
    return route.fulfill({ headers, status: ++attempts === 1 ? 500 : 204 });
  });
  await page.route("**/rpc/gamification_enabled", (route) =>
    route.request().method() === "OPTIONS"
      ? route.fallback()
      : route.fulfill({ headers, json: attempts === 2 }),
  );
  await page.goto("./#/achievements");
  await page.getByRole("button", { name: "Enable achievements" }).click();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Level 1" })).toBeVisible();
  await expect(page.locator(".fancy-achievements")).toHaveCount(0);
});

test.describe("Dutch coaching", () => {
  test.use({ language: "nl" });
  test("searches the directory and opens a profile", async ({ page }) => {
    await page.route("**/rest/v1/rpc/trainer_directory", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fallback()
        : route.fulfill({
            headers: { "access-control-allow-origin": "*" },
            json:
              route.request().postDataJSON().p_search === "Kracht"
                ? [
                    {
                      user_id: member,
                      username: "rowan",
                      display_name: "Rowan",
                      avatar: "bolt",
                      biography: "Personal trainer",
                      specialties: "Krachttraining",
                    },
                  ]
                : [],
          }),
    );
    await page.goto("./#/coaching");
    await expect(
      page.getByRole("button", { name: "Mijn coach", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Coach zoeken" }).click();
    await page
      .getByLabel("Zoek op trainernaam of specialisatie")
      .fill("Kracht");
    await page
      .getByLabel("Zoek op trainernaam of specialisatie")
      .press("Enter");
    await page.getByRole("button", { name: "Profiel bekijken" }).click();
    await expect(page.getByRole("dialog")).toContainText("Krachttraining");
  });
});

test.describe("trainee dashboard", () => {
  test.use({ trainer: true });
  test("saves three measurements, applies presets and limits pending access", async ({
    page,
    browserName,
  }) => {
    const relation = "45000000-0000-4000-8000-000000000075";
    const person = {
      id: relation,
      display_name: "Mira Jacobs",
      username: "mjacobs",
    };
    let config = {
      period: "30",
      primary: relation,
      slots: [
        { key: "workouts", calc: "value" },
        { key: "nutritionRate", calc: "percent" },
        { key: "bodyweight", calc: "latest" },
      ],
    };
    let presets: object | null = null;
    const goal = {
      id: relation,
      name: "Bench press",
      current: 65,
      target: 100,
    };
    await page.route("**/rest/v1/rpc/**", (route) => {
      const req = route.request();
      if (req.method() === "OPTIONS") return route.fallback();
      const input = req.postDataJSON();
      const answer = (json: unknown) =>
        route.fulfill({
          headers: { "access-control-allow-origin": "*" },
          json,
        });
      switch (new URL(req.url()).pathname.split("/").pop()) {
        case "my_trainees":
          return answer([person]);
        case "trainee_history":
          return answer([
            {
              ...person,
              status: input.p_filter === "pending" ? "pending" : "disconnected",
            },
          ]);
        case "trainee_cards":
          return answer([
            {
              relationship: relation,
              subject: member,
              goal,
              metrics: [15, 92, 72],
              config: input.p_preview ?? config,
            },
          ]);
        case "dashboard_presets":
          presets = input.p_settings ?? presets;
          return answer(presets);
        case "dashboard_items":
          return answer({ goals: [goal], habits: [] });
        case "dashboard_preferences":
          config = input.p_config;
          return answer(null);
        default:
          return route.fallback();
      }
    });
    await page.goto("./#/my-trainees");
    const card = page.getByRole("article").first();
    await expect(card).toContainText("65%");
    await expect(card.locator("img")).toHaveCount(0);
    await expect(card).not.toContainText("@");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    if (browserName !== "firefox")
      expect(
        (await new AxeBuilder({ page }).include(".td-page").analyze())
          .violations,
      ).toEqual([]);
    await page.getByRole("button", { name: "Dashboard presets" }).click();
    const modal = page.getByRole("dialog");
    await modal.getByLabel("Preset", { exact: true }).selectOption("");
    await modal.getByLabel("Name", { exact: true }).fill("Cardio");
    await modal.getByLabel("Measurement 1").selectOption("minutes");
    await modal
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(modal.getByText("Changes saved.")).toBeVisible();
    await page.keyboard.press("Escape");
    await card.getByRole("button", { name: "Manage" }).click();
    await modal
      .getByLabel("Preset", { exact: true })
      .selectOption({ label: "Cardio" });
    await modal.getByRole("button", { name: "Apply preset" }).click();
    await expect(modal.getByLabel("Measurement 1")).toHaveValue("minutes");
    await modal.getByLabel("Measurement 2").selectOption("protein");
    await modal.getByLabel("Measurement 3").selectOption("waist");
    await modal.getByLabel("Date range").selectOption("14");
    await modal
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(modal).toHaveCount(0);
    await page.reload();
    await expect(card).toContainText("Last 14 days");
    expect(config.slots.map((s) => s.key)).toEqual([
      "minutes",
      "protein",
      "waist",
    ]);
    await page.getByRole("button", { name: "Pending", exact: true }).click();
    await expect(
      card.getByRole("button", { name: "Accept request" }),
    ).toBeVisible();
    await expect(card.getByText("Bench press")).toHaveCount(0);
    await page.getByRole("button", { name: "Archived", exact: true }).click();
    await expect(card.getByText("Disconnected")).toBeVisible();
  });
});

test.describe("Dutch trainee dashboard", () => {
  test.use({ trainer: true, language: "nl" });
  test("shows initials on tablet with no recorded measurements", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 820, height: 1040 });
    const id = "45000000-0000-4000-8000-000000000075";
    await page.route("**/rest/v1/rpc/my_trainees", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fallback()
        : route.fulfill({
            headers: { "access-control-allow-origin": "*" },
            json: [{ id, display_name: "Lou De Smet", username: "lou" }],
          }),
    );
    await page.route("**/rest/v1/rpc/trainee_cards", (route) =>
      route.request().method() === "OPTIONS"
        ? route.fallback()
        : route.fulfill({
            headers: { "access-control-allow-origin": "*" },
            json: [
              {
                relationship: id,
                subject: member,
                goal: null,
                metrics: [null, null, null],
                config: {
                  period: "30",
                  slots: [
                    { key: "workouts", calc: "value" },
                    { key: "nutritionRate", calc: "percent" },
                    { key: "bodyweight", calc: "latest" },
                  ],
                },
              },
            ],
          }),
    );
    await page.goto("./#/my-trainees");
    await expect(page.getByText("Geen gegevens", { exact: true })).toHaveCount(
      3,
    );
    await expect(page.getByText("LS", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Geen hoofddoel gekozen" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
});

for (const trainer of [true, false]) {
  test.describe(trainer ? "Trainer inbox" : "Trainee inbox", () => {
    test.use({
      trainer,
      diaryTheme: "fancy",
      language: trainer ? "nl" : "en",
      reducedMotion: "reduce",
    });
    test("filters notifications and marks only the opened conversation read", async ({
      page,
      isMobile,
    }) => {
      const trainee_id = trainer ? "other" : member;
      const rows = [
        "coaching_video_replied",
        "accepted",
        "requested",
        "trainer_applied",
      ].map((event, index) => ({
        id: String(index),
        owner_id: member,
        event,
        related_id: index === 1 ? "relation" : null,
        coaching_video_id: index === 0 ? "video" : null,
        coaching_videos:
          index === 0
            ? {
                relationship_id: "relation",
                trainer_relationships: { trainee_id },
              }
            : null,
        created_at: "2026-12-14T08:25:00Z",
        read_at: null as string | null,
      }));
      await page.route("**/rpc/coaching_connections", (route) =>
        route.fulfill({
          json: [
            {
              id: "relation",
              status: "accepted",
              trainee_id,
              display_name: "Robin Test",
            },
          ],
        }),
      );
      let failRead = true;
      await page.route("**/rest/v1/notifications?**", async (route) => {
        const req = route.request();
        const params = new URL(req.url()).searchParams;
        const events = params.get("event")?.slice(4, -1).split(",");
        const selected = rows.filter(
          (row) =>
            (!events || events.includes(row.event)) &&
            (!params.has("read_at") || !row.read_at),
        );
        if (req.method() === "HEAD")
          return route.fulfill({
            headers: {
              "content-range": "*/" + selected.length,
              "access-control-expose-headers": "content-range",
            },
          });
        if (req.method() === "PATCH") {
          expect(params.get("owner_id")).toBe("eq." + member);
          expect(params.get("read_at")).toBe("is.null");
          expect(params.get("id")).toBe("eq.0");
          if (failRead) {
            failRead = false;
            return route.fulfill({
              status: 403,
              json: { message: "Unable to save" },
            });
          }
          rows[0]!.read_at = req.postDataJSON().read_at;
          return route.fulfill({ status: 204 });
        }
        await route.fulfill({ json: selected });
      });
      await page.goto("./#/notifications");
      const inbox = page.locator(".fancy-inbox");
      await expect(inbox.getByRole("article")).toHaveCount(4);
      const messages = inbox.getByRole("button", {
        name: trainer ? "Berichten (1)" : "Messages (1)",
      });
      await expect(messages).toBeVisible();
      await expect(inbox).toBeInViewport();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      expect(
        (await new AxeBuilder({ page }).include(".fancy-inbox").analyze())
          .violations,
      ).toEqual([]);
      await expect(
        inbox.getByRole("article").nth(1).getByRole("link"),
      ).toHaveAttribute("href", "#/coaching?coach=relation");
      await messages.press("Enter");
      await expect(inbox.getByRole("article")).toHaveCount(1);
      const name = inbox.getByText(
        trainer ? "Trainee Robin Test" : "Trainer Robin Test",
      );
      await expect(name).toBeVisible();
      await name.click();
      await expect(inbox.getByRole("alert")).toBeVisible();
      expect(rows[0]!.read_at).toBeNull();
      if (isMobile) await name.tap();
      else if (trainer) await inbox.getByRole("link").press("Enter");
      else await inbox.getByText("Open conversation").click();
      await expect(page).toHaveURL(
        trainer
          ? /my-trainees\/relation\?tab=videos&video=video/
          : /coaching\?view=videos&video=video/,
      );
      await expect(inbox).toBeHidden();
      expect(rows[0]!.read_at).toBeTruthy();
      await page.goto("./#/notifications");
      await expect(inbox.locator('[data-unread="true"]')).toHaveCount(3);
      await expect(
        inbox.getByRole("article").first().locator('[data-unread="false"]'),
      ).toHaveCount(1);
    });
  });
}

test("food catalog previews, saves, compares, filters and edits a label", async ({
  page,
}, testInfo) => {
  const categories = [
    "Snacks",
    "Fruits",
    "Vegetables",
    "Grains",
    "Meat",
    "Dairy",
    "Drinks",
  ].map((name) => ({
    id: name === "Fruits" ? "fruit" : name.toLowerCase(),
    name_en: name,
    name_nl: name,
  }));
  const base = {
    name: "Apple",
    category_id: "fruit",
    basis: "g",
    brand: null,
    description: null,
    name_en: null,
    name_nl: null,
    reference_amount: 100,
    kcal: 52,
    protein: 0.3,
    carbs: 13.8,
    fat: 0.2,
    saturated: null,
    unsaturated: null,
    fiber: null,
    sugar: null,
    salt: null,
    servings: [],
    links: [],
    barcodes: [],
  } satisfies FoodInput;
  let saved: FoodInput | undefined;
  let favorite = false;
  await page.route("**/rest/v1/**", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fallback();
    const path = new URL(req.url()).pathname;
    if (path.endsWith("food_categories"))
      return route.fulfill({ json: categories });
    if (path.endsWith("food_favorites")) {
      if (req.method() !== "GET") favorite = req.method() === "POST";
      return route.fulfill({ json: favorite ? [{ food_id: "mine" }] : [] });
    }
    if (path.endsWith("save_food")) {
      const { p_id, p_food } = req.postDataJSON();
      expect(p_id).toBe(saved ? "mine" : null);
      saved = p_food;
      return route.fulfill({ json: "mine" });
    }
    if (!path.endsWith("search_foods")) return route.fallback();
    const { p_category, p_search, p_favorites } = req.postDataJSON();
    const rows = [
      { ...base, id: "apple" },
      { ...base, name: "Milk", id: "milk", basis: "ml", category_id: "dairy" },
      { ...base, name: "Chicken breast", category_id: "meat", id: "chicken" },
      ...(saved ? [{ ...saved, id: "mine", creator_id: member }] : []),
    ];
    return route.fulfill({
      json: rows.filter(
        (r) =>
          (!p_category || r.category_id === p_category) &&
          (!p_favorites || (favorite && r.id === "mine")) &&
          (!p_search ||
            [r.name, r.brand, ...r.barcodes].some((s) =>
              s?.includes(p_search),
            )),
      ),
    });
  });
  await page.goto("./#/foods");
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /Edit food/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Create food" }).click();
  const dialog = page.getByRole("dialog");
  const preview = dialog.getByRole("region", { name: "Preview" });
  await dialog.getByLabel("Food name").fill("Choco Bites");
  await dialog.getByLabel("Category").selectOption("snacks");
  await dialog.getByLabel("Calories (kcal)").fill("435");
  await dialog.getByLabel("Protein (g)").fill("28,4");
  await dialog.getByLabel("Total fat (g)").fill("22");
  await dialog.getByLabel("Saturated fat (g)", { exact: true }).fill("22.1");
  const save = dialog.getByRole("button", { name: "Save food" });
  await save.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByLabel("Saturated fat (g)", { exact: true }).fill("8.6");
  await expect(preview).toContainText("28.4 g");
  await expect(preview).toContainText("—");
  await expect(dialog.getByLabel("Sugar (g)")).toBeHidden();
  await dialog.getByText("Additional nutrition (optional)").click();
  await dialog.getByLabel("Sugar (g)").fill("0");
  await dialog.getByLabel("Salt (g)").fill("0.25");
  await dialog.evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({
    path: testInfo.outputPath("label.png"),
    scale: "css",
  });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  expect(
    (await new AxeBuilder({ page }).include(".food-modal").analyze())
      .violations,
  ).toEqual([]);
  await dialog.getByLabel("Size name").fill("Scoop");
  await dialog.getByLabel("Grams", { exact: true }).fill("30");
  await dialog.getByLabel("Barcodes (optional)").fill("00123456\n00765432");
  await dialog
    .getByLabel("URL (optional)")
    .fill("https://shop.example/product");
  await dialog.getByRole("button", { name: "Add purchase link" }).click();
  const second = dialog.getByLabel("URL (optional)").nth(1);
  await second.fill("invalid");
  await save.click();
  await expect(second).toHaveAttribute("aria-invalid", "true");
  await dialog.getByRole("button", { name: "Remove link 2" }).click();
  await dialog.getByRole("button", { name: "Add size" }).click();
  await dialog.getByLabel("Size name").nth(1).fill("Double scoop");
  await dialog.getByLabel("Grams", { exact: true }).nth(1).fill("60");
  await save.click();
  await expect(dialog).toBeHidden();
  expect(saved).toMatchObject({
    name: "Choco Bites",
    brand: null,
    protein: 28.4,
    sugar: 0,
    carbs: null,
    unsaturated: null,
    salt: 0.25,
    barcodes: ["00123456", "00765432"],
    servings: [
      { name: "Scoop", quantity: 30 },
      { name: "Double scoop", quantity: 60 },
    ],
  });
  await expect(page.getByRole("article")).toHaveCount(4);
  await page.screenshot({
    path: testInfo.outputPath("catalog.png"),
    scale: "css",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    (await new AxeBuilder({ page }).include(".food-catalog").analyze())
      .violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "Snacks", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: /^Choco Bites/ }).click();
  await page.getByLabel("Serving", { exact: true }).selectOption("Scoop");
  await expect(page.getByText("8.52 g")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "shop.example" }),
  ).toHaveAttribute("href", "https://shop.example/product");
  await page
    .getByRole("button", { name: "Add Choco Bites to favorites" })
    .click();
  await expect(
    page.getByRole("button", { name: "Remove Choco Bites from favorites" }),
  ).toBeVisible();
  await page.getByRole("checkbox", { name: /Include Choco/ }).check();
  await page.getByRole("button", { name: "All foods" }).click();
  await expect(
    page.getByRole("checkbox", { name: /Include Milk/ }),
  ).toBeDisabled();
  await page.getByRole("checkbox", { name: /Include Apple/ }).check();
  await expect(
    page.getByRole("table").getByText("Protein per 100 kcal"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("button", { name: /Edit food/ }).click();
  await dialog.getByLabel("Brand (optional)").fill("Harvest");
  await page.keyboard.press("Escape");
  const discard = page.getByRole("dialog", {
    name: "Discard unsaved changes?",
  });
  const keep = discard.getByRole("button", { name: "Keep editing" });
  await expect(keep).toBeFocused();
  await page.screenshot({
    path: testInfo.outputPath("discard.png"),
    scale: "css",
  });
  expect(
    (await new AxeBuilder({ page }).include(".food-discard").analyze())
      .violations,
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(discard).toBeHidden();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await keep.click();
  await expect(dialog.getByLabel("Brand (optional)")).toHaveValue("Harvest");
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("article")).toContainText("Harvest");
});

test.describe("Dutch food catalog", () => {
  test.use({ language: "nl", reducedMotion: "reduce" });
  test("keeps a manually entered barcode after camera denial on a tablet", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 820, height: 1024 });
    await page.route("**/food_categories?**", (route) =>
      route.fulfill({
        json: [
          { id: "dairy", name_en: "Dairy", name_nl: "Zuivel" },
          { id: "fruit", name_en: "Fruits", name_nl: "Fruit" },
        ],
      }),
    );
    await page.goto("./#/foods");
    await page.evaluate(() =>
      Object.defineProperty(navigator, "mediaDevices", { value: undefined }),
    );
    await page.getByRole("button", { name: "Barcode scannen" }).click();
    await expect(page.getByText(/Camera niet beschikbaar/)).toBeVisible();
    const search = page.getByRole("searchbox");
    await search.fill("00123456");
    await page.waitForRequest(
      (r) =>
        r.url().includes("search_foods") &&
        r.postData()?.includes("00123456") === true,
    );
    await page.getByRole("button", { name: "Voedingsmiddel aanmaken" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Barcodes (optioneel)")).toHaveValue(
      "00123456",
    );
    await dialog.getByLabel("Categorie").selectOption("dairy");
    await dialog.getByLabel("Referentiehoeveelheid").fill("250");
    await dialog.getByLabel("Basis voor voedingswaarden").selectOption("ml");
    await dialog.getByLabel("Eiwitten (g)").fill("12,5");
    const preview = dialog.getByRole("region", { name: "Voorbeeld" });
    await expect(preview).toContainText("Zuivel · Per 250 ml");
    await expect(preview).toContainText("12,5 g");
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await dialog.getByRole("button", { name: "Annuleren" }).click();
    await page.getByRole("button", { name: "Wijzigingen verwerpen" }).click();
    await expect(dialog).toBeHidden();
  });
});

test("food catalog guards browser Back while editing and saving", async ({
  page,
  isMobile,
}) => {
  const original = page.url();
  let finishLookup!: () => void;
  const lookup = new Promise<void>((resolve) => {
    finishLookup = resolve;
  });
  await page.route("**/food_categories?**", (route) =>
    route.fulfill({
      json: [{ id: "fruit", name_en: "Fruits", name_nl: "Fruit" }],
    }),
  );
  await page.route("**/rpc/search_foods", async (route) => {
    if (route.request().postDataJSON().p_search === "Fresh pear") await lookup;
    await route.fulfill({ json: [] });
  });
  await page.route("**/rpc/save_food", (route) =>
    route.fulfill({ json: "pear" }),
  );
  if (isMobile)
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Food database" }).click();
  const create = page.getByRole("button", { name: "Create food" });
  await create.click();
  const name = page.getByLabel("Food name", { exact: true });
  await name.fill("Pear");
  const discard = page.getByRole("dialog", {
    name: "Discard unsaved changes?",
  });
  const back = () => page.evaluate(() => history.back());
  await back();
  await discard.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/#\/foods$/);
  await expect(name).toHaveValue("Pear");
  await back();
  await discard.getByRole("button", { name: "Discard changes" }).click();
  await expect(page).toHaveURL(original);
  if (isMobile)
    await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Food database" }).click();
  await create.click();
  await name.fill("Fresh pear");
  await page.getByRole("button", { name: "Save food" }).click();
  await expect(name).toBeDisabled();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener("hashchange", () => resolve(), { once: true });
        history.back();
      }),
  );
  await expect(page).toHaveURL(/#\/foods$/);
  await expect(discard).toBeHidden();
  finishLookup();
  await expect(page.getByText("Food saved.")).toBeVisible();
});

for (const language of ["en", "nl"] as const) {
  test.describe("Fancy overview " + language, () => {
    test.use({ language, diaryTheme: "fancy", reducedMotion: "reduce" });
    test("shows daily targets, water and habits without a quick actions section", async ({
      page,
      isMobile,
    }, testInfo) => {
      const nl = language === "nl";
      const overview = page.locator(".fancy-overview");
      await expect(
        overview.getByText(
          nl
            ? "Vandaag is er nog geen voeding gelogd."
            : "No nutrition logged today.",
        ),
      ).toBeVisible();
      const data: Record<string, [number, number]> = {
        kcal: [1842, 2500],
        protein: [118, 125],
        carbs: [210, 300],
        fat: [62, 60],
        water: [1800, 2500],
      };
      await page.route(
        /\/rest\/v1\/(rpc\/nutrition_daily|habits|habit_completions)\b/,
        async (route) => {
          const req = route.request();
          if (req.method() === "OPTIONS") return route.fallback();
          const url = new URL(req.url());
          if (url.pathname.endsWith("nutrition_daily")) {
            const { p_subject, p_from, p_to, p_metric } = req.postDataJSON();
            expect(p_subject).toBe(member);
            const [actual, target] = data[p_metric]!;
            const row = { day: p_to, actual, target, partial: false };
            return route.fulfill({
              json:
                p_from === p_to
                  ? [row]
                  : [
                      {
                        day: p_from,
                        actual: p_metric === "kcal" ? 1158 : null,
                        target,
                        partial: true,
                      },
                      row,
                    ],
            });
          }
          if (url.pathname.endsWith("/habits"))
            return route.fulfill({
              json: [1, 2, 3, 4, 5].map((id) => ({ id: String(id) })),
            });
          if (url.searchParams.get("select") === "completed_on") {
            const first = url.searchParams.get("offset") === "0";
            return route.fulfill({
              json: first
                ? Array.from({ length: 1000 }, () => ({
                    completed_on: "2026-03-01",
                  }))
                : [
                    { completed_on: "2026-03-01" },
                    { completed_on: "2026-03-02" },
                  ],
            });
          }
          return route.fulfill({
            json: [1, 2, 3, 4].map((id) => ({
              habit_id: String(id),
              completed_on: "2026-03-01",
            })),
          });
        },
      );
      await page.reload();
      await expect(overview.getByText("74%")).toBeVisible();
      await expect(overview.getByText("103%")).toBeVisible();
      await expect(overview.getByText(nl ? "1,8 L" : "1.8 L")).toBeVisible();
      await expect(overview.getByText("4 / 5")).toBeVisible();
      await expect(
        overview.getByText(/Quick actions|Snelkoppelingen/),
      ).toHaveCount(0);
      await expect(
        overview.getByRole("link", {
          name: nl ? "Voeding loggen" : "Log food",
        }),
      ).toHaveAttribute("href", "#/diary");
      await expect(
        overview.getByRole("link", {
          name: nl ? "Details bekijken" : "View details",
        }),
      ).toHaveAttribute("href", "#/habits");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath("overview.png"),
        scale: "css",
        fullPage: true,
      });
      expect(
        (await new AxeBuilder({ page }).include(".fancy-overview").analyze())
          .violations,
      ).toEqual([]);
      if (!isMobile) await page.setViewportSize({ width: 820, height: 1024 });
      const range = overview.getByRole("combobox", {
        name: nl ? "Datumbereik" : "Date range",
      });
      await range.focus();
      await range.selectOption("days30");
      await expect(overview.getByText("60%")).toBeVisible();
      await expect(overview.getByText("2 / 30")).toBeVisible();
      await expect(
        overview
          .getByText(nl ? "Gedeeltelijke gegevens" : "Partial data")
          .first(),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await range.selectOption("today");
      await expect(overview.getByText("74%")).toBeVisible();
    });
  });
}
